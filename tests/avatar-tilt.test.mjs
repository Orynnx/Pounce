import assert from "node:assert/strict";
import test from "node:test";
import {
	createTiltFilter,
	observeTilt,
	screenGravity,
} from "../src/utils/avatar-tilt.ts";

const neutral = { x: 0, y: 0 };

test("竖屏、左右横屏按屏幕横轴取重力，法线方向不变", () => {
	const portrait = screenGravity(0, 30, 0);
	const left = screenGravity(30, 0, 90);
	const right = screenGravity(-30, 0, 270);
	for (const { x, z } of [portrait, left, right]) {
		assert.ok(Math.abs(x + 0.5) < 1e-10);
		assert.ok(Math.abs(z - Math.sqrt(0.75)) < 1e-10);
	}
});

test("以唤醒的握持角度为零点，过滤手抖，双轴反向且限制极值", () => {
	const filter = createTiltFilter({ x: -0.7, z: 0.6 }, 0);
	assert.deepEqual(filter({ x: -0.695, z: 0.595 }, 100), neutral);
	const shifted = filter({ x: -0.4, z: 0.3 }, 200);
	assert.ok(Math.abs(shifted.x + 0.294) < 0.003);
	assert.ok(Math.abs(shifted.y - 0.294) < 0.003);
	assert.deepEqual(filter({ x: 0.7, z: -0.6 }, 300), { x: -1, y: 1 });
});

test("捏脸期间继续跟随，松手停稳约 950ms 后渐进回正", () => {
	const filter = createTiltFilter({ x: 0, z: 1 }, 0);
	const tilted = { x: 0.6, z: 0.8 };
	let pose;
	for (let ms = 20; ms <= 3000; ms += 20) pose = filter(tilted, ms, true);
	assert.ok(pose.x < -0.59 && pose.y > 0.19);
	for (let ms = 3020; ms <= 3940; ms += 20) pose = filter(tilted, ms, false);
	assert.ok(pose.x < -0.59);
	for (let ms = 3960; ms <= 4380; ms += 20) pose = filter(tilted, ms, false);
	assert.ok(Math.abs(pose.x + 0.6 / Math.E - 0.006) < 0.001);
	for (let ms = 4400; ms <= 7000; ms += 20) pose = filter(tilted, ms, false);
	assert.deepEqual(pose, neutral);
});

// 独立推进传感器时钟和绘制帧，避免用真实定时器让测试依赖机器负载。
function sensorSession(t, beta = 0, legacy = false) {
	const controller = new AbortController();
	const orientation = Object.assign(new EventTarget(), { angle: 0 });
	globalThis.window = new EventTarget();
	globalThis.screen = legacy ? {} : { orientation };
	let time = 0;
	let wakes = 0;
	t.mock.method(performance, "now", () => time);
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const sensor = observeTilt(() => wakes++, controller.signal);
	sensor.setActive(true);
	t.after(() => {
		controller.abort();
		delete globalThis.screen;
		delete globalThis.window;
	});
	function advance(ms) {
		time += ms;
		t.mock.timers.tick(ms);
	}
	return {
		sensor,
		controller,
		orientation,
		advance,
		get wakes() {
			return wakes;
		},
		sample: () => sensor.sample(time, false),
		send(gamma, ms = 16) {
			advance(ms);
			window.dispatchEvent(
				Object.assign(new Event("deviceorientation"), { beta, gamma }),
			);
		},
	};
}

test("只提供旧版屏幕方向时，转屏重新校准。两套接口同时存在时，优先读 screen", (t) => {
	const session = sensorSession(t, 0, true);
	window.orientation = 180;
	session.send(0);
	session.send(20);
	assert.ok(session.sample().x < 0);
	window.dispatchEvent(new Event("orientationchange"));
	assert.deepEqual(session.sample(), neutral);
	screen.orientation = session.orientation;
	session.send(0);
	session.send(20);
	assert.ok(session.sample().x > 0);
});

for (const zero of [0, 0.2]) {
	test(`起点 ${zero}°，正负 0.2° 的持续微抖不会反复唤醒`, (t) => {
		const session = sensorSession(t);
		if (!zero) session.send(0);
		for (let i = 0; i < 600; i++) {
			session.send(i % 2 ? -0.2 : 0.2, 1000 / 60);
			assert.deepEqual(session.sample(), neutral);
		}
		assert.equal(session.wakes, 0);

		// 明显转动后，围绕新姿态的同一微抖也不能续约绘制。
		session.send(12.2);
		assert.equal(session.wakes, 1);
		for (let i = 0; i < 600; i++) {
			session.send(i % 2 ? 12.2 : 11.8);
			session.sample();
		}
		assert.equal(session.wakes, 1);
		assert.deepEqual(session.sample(), neutral);
	});
}

test("慢转能累计，刚越界的孤立采样会唤醒，长时间静止后的动作立即响应", (t) => {
	const session = sensorSession(t);
	session.send(0);
	for (const gamma of [0.1, 0.2, 0.3]) session.send(gamma);
	assert.equal(session.wakes, 0);
	session.send(0.4);
	session.advance(120);
	assert.equal(session.wakes, 1);
	assert.ok(session.sample().x > 0);
	session.send(15, 60000);
	assert.equal(session.wakes, 2);
	assert.ok(session.sample().x > 0.2);
	for (let i = 0; i < 50; i++) {
		session.advance(150);
		session.sample();
	}
	assert.deepEqual(session.sample(), neutral);
	// 旧滤波器对极小偏移可能仍然输出零，这里单独核对唤醒与实际转头。
	session.send(15.4, 60000);
	assert.equal(session.wakes, 3);
	session.send(15.95, 60000);
	assert.equal(session.wakes, 4);
	assert.ok(session.sample().x > 0);
});

test("横竖屏切换、离屏、卸载都会撤销待确认的微小动作", (t) => {
	const session = sensorSession(t);
	session.send(0);
	session.send(0.4);
	session.orientation.dispatchEvent(new Event("change"));
	session.advance(200);
	session.send(0);
	session.send(0.4);
	session.sensor.setActive(false);
	session.advance(200);
	session.sensor.setActive(true);
	session.send(0);
	session.send(0.4);
	session.controller.abort();
	session.sensor.setActive(true);
	session.send(30, 200);
	assert.equal(session.wakes, 0);
	assert.deepEqual(session.sample(), neutral);
});

for (const beta of [0, 30]) {
	test(`握持 ${beta}° 时双向交替的 ±0.4° 采样不会触发持续绘制`, (t) => {
		const session = sensorSession(t, beta);
		session.send(0);
		for (let i = 0; i < 600; i++) {
			session.send(i % 2 ? -0.4 : 0.4);
			assert.deepEqual(session.sample(), neutral);
		}
		assert.equal(session.wakes, 0);
		session.send(0);
		session.advance(200);
		assert.equal(session.wakes, 0);

		// 大幅转头无需等待，后续回到新中心的噪声也不能延长唤醒。
		session.send(10, 16);
		assert.equal(session.wakes, 1);
		for (let i = 0; i < 600; i++) {
			session.send(i % 2 ? 9.6 : 10.4);
			session.sample();
		}
		assert.equal(session.wakes, 1);
		assert.deepEqual(session.sample(), neutral);
		session.send(-20);
		assert.equal(session.wakes, 2);
		assert.ok(session.sample().x < 0);
	});
}
