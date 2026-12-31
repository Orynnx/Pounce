type Gravity = { x: number; z: number };
type Tilt = { x: number; y: number };
type TiltFilter = (raw: Gravity, time: number, dragging?: boolean) => Tilt;

export interface TiltSensor {
	setActive(active: boolean): void;
	sample(now: number, dragging: boolean): Tilt;
}

// 和背屏壁纸一样，用重力方向判断手机往哪边倾斜。按浏览器的 Z-X′-Y″ 旋转顺序，
// 算出沿屏幕左右和垂直于屏幕的两个分量。这样原地转身时，头像不会跟着偏转。
export function screenGravity(
	beta: number,
	gamma: number,
	angle: number,
): Gravity {
	const rad = Math.PI / 180;
	const x = -Math.cos(beta * rad) * Math.sin(gamma * rad);
	const y = Math.sin(beta * rad);
	const z = Math.cos(beta * rad) * Math.cos(gamma * rad);
	return { x: x * Math.cos(angle * rad) - y * Math.sin(angle * rad), z };
}

// 沿用小米背屏壁纸的默认值。角度先换算成重力分量，下面的阈值都以 1g 为单位。
const deadZone = 0.006;
const movementThreshold = 0.012;
const maxDeltaMs = 120;
const fastMotion = 0.055;
// 握稳一会儿后，头像才开始慢慢转回正面。440ms 是回正的时间常数，
// 每过这段时间约消除 63% 的偏差。直接把当前姿势设为零点会让头像突然跳回去。
const recenterDelayMs = 950;
const recenterTimeConstantMs = 440;
const neutral: Tilt = { x: 0, y: 0 };
const distance = (a: Gravity, b: Gravity): number =>
	Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));

// 小幅倾斜多滤掉一点噪声，大幅摇动时把响应时间从 62ms 缩短到 20ms。
function followGravity(smooth: Gravity, raw: Gravity, dt: number): void {
	const filterMs = 62 - 42 * Math.min(1, distance(raw, smooth) / fastMotion);
	const follow = 1 - Math.exp(-dt / filterMs);
	smooth.x += (raw.x - smooth.x) * follow;
	smooth.z += (raw.z - smooth.z) * follow;
}

// 沿用壁纸默认的中档增益 1、双轴反向。先扣除手抖死区，越过边界时不会跳动。
function reversed(delta: number): number {
	if (Math.abs(delta) <= deadZone) return 0;
	return -Math.sign(delta) * Math.min(1, Math.abs(delta) - deadZone);
}

export function createTiltFilter(first: Gravity, now: number): TiltFilter {
	const smooth = { ...first };
	const base = { ...first };
	let anchor = first;
	let last = now;
	let still = 0;

	return (raw, time, dragging) => {
		const dt = Math.max(0, Math.min(maxDeltaMs, time - last));
		last = time;
		followGravity(smooth, raw, dt);

		// 用上一次有明显移动的位置作参照，慢慢转动也能累计到阈值。
		// 捏脸时只暂停回正，倾斜仍参与动画。
		if (dragging || distance(smooth, anchor) > movementThreshold) {
			anchor = { ...smooth };
			still = 0;
		} else {
			still = Math.min(5000, still + dt);
		}
		if (still > recenterDelayMs) {
			const center = 1 - Math.exp(-dt / recenterTimeConstantMs);
			base.x += (smooth.x - base.x) * center;
			base.z += (smooth.z - base.z) * center;
		}
		return { x: reversed(smooth.x - base.x), y: reversed(smooth.z - base.z) };
	};
}

export function observeTilt(wake: () => void, signal: AbortSignal): TiltSensor {
	let listening = false;
	let raw: Gravity | undefined;
	let lastWake: Gravity | undefined;
	let smoothed: Gravity | undefined;
	let filter: TiltFilter | undefined;
	let pending: ReturnType<typeof setTimeout> | undefined;
	let lastReading = 0;

	function cancelPending(): void {
		clearTimeout(pending);
		pending = undefined;
	}

	function reset(): void {
		cancelPending();
		raw = lastWake = smoothed = filter = undefined;
	}

	function confirmLastReading(): void {
		pending = undefined;
		if (!raw) return;
		lastWake = raw;
		smoothed = { ...raw };
		wake();
	}

	function read({ beta, gamma }: DeviceOrientationEvent): void {
		if (
			beta === null ||
			gamma === null ||
			!Number.isFinite(beta) ||
			!Number.isFinite(gamma)
		)
			return;
		// 旧浏览器可能只在 window 上提供横竖屏角度。两套接口都有时，以 screen 的角度为准。
		const legacyWindow: { readonly orientation?: number } = window;
		const angle = screen.orientation?.angle ?? legacyWindow.orientation ?? 0;
		raw = screenGravity(beta, gamma, angle);
		const now = performance.now();
		const gap = now - lastReading;
		lastReading = now;
		cancelPending();
		if (!lastWake || !smoothed) {
			lastWake = raw;
			smoothed = { ...raw };
			filter = createTiltFilter(raw, now);
			return;
		}

		// 传感器可能比绘制帧更密集。这里只用同一低通响应判断是否需要唤醒，
		// 真正绘制时依然使用原始采样，避免把头像动作滤两次。
		if (gap >= maxDeltaMs || distance(raw, smoothed) >= fastMotion) {
			// 长时间无采样后重新握持，或已经达到最快响应区间，直接跟上。
			smoothed = { ...raw };
		} else {
			followGravity(smoothed, raw, gap);
		}

		if (distance(smoothed, lastWake) > deadZone) {
			// 以上次真正唤醒的位置为基准，缓慢转动也能累积到阈值。
			lastWake = { ...smoothed };
			wake();
		} else if (distance(raw, lastWake) > deadZone) {
			// 略越界的最后一帧可能没有后续采样。在一个最大步长后补一次确认。
			// 连续采样由上面的滤波判断，不能让正负交替的噪声定时唤醒。
			pending = setTimeout(confirmLastReading, maxDeltaMs);
		}
	}

	// 只接收浏览器已放行的事件。没有传感器、未授权或返回空值时保持原交互。
	function setActive(visible: boolean): void {
		const active = visible && !signal.aborted;
		if (active === listening) return;
		listening = active;
		reset();
		if (active) window.addEventListener("deviceorientation", read);
		else window.removeEventListener("deviceorientation", read);
	}
	signal.addEventListener("abort", () => setActive(false), { once: true });
	if (screen.orientation)
		screen.orientation.addEventListener("change", reset, { signal });
	else window.addEventListener("orientationchange", reset, { signal });

	return {
		setActive,
		sample(now: number, dragging: boolean): Tilt {
			return filter && raw ? filter(raw, now, dragging) : neutral;
		},
	};
}
