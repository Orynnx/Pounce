import { Quaternion, Vector3 } from "three";

// Spring15.py 的实时版本。模型携带各束发根、质量点、阻尼和额头接触约束。
const vec = ([x, y, z]) => new Vector3(x, z, -y);
const up = new Vector3(0, 1, 0);
export function springHair(model, config) {
	const chains = config.chains.map(
		([name, h, q, hz, damping, gain, limit, parent]) => {
			const pivot = vec(h),
				point = vec(q),
				arm = point.clone().sub(pivot);
			const axis = arm
				.clone()
				.cross(vec([q[0] * 0.45, -1, q[2] * 0.22]).normalize());
			return {
				bone: model.getObjectByName(name),
				pivot,
				point,
				arm,
				parent,
				axis,
				fringe: /Hair_(Front|Fork|Temple)/.test(name),
				gain: new Vector3(gain[0], gain[2], gain[1]).divideScalar(
					arm.lengthSq(),
				),
				omega: 2 * Math.PI * hz,
				damping,
				limit: (limit * Math.PI) / 180,
				pos: new Vector3(),
				velocity: new Vector3(),
				torque: new Vector3(),
				angle: new Vector3(),
				speed: new Vector3(),
				rotation: new Vector3(),
			};
		},
	);
	const [cols, rows, bounds] = config.contact;
	const planes = rows.map((row, i) => ({
		row,
		b: bounds[i],
		norm: row.reduce((s, n) => s + n * n, 0),
	}));
	const values = new Float64Array(cols.length);
	function contact() {
		for (let j = 0; j < cols.length; j++) {
			const c = cols[j],
				v = chains[Math.floor(c / 3)].rotation;
			values[j] = c % 3 === 0 ? v.x : c % 3 === 1 ? -v.z : v.y;
		}
		for (let pass = 0; pass < 5; pass++) {
			let worst = 0,
				plane;
			for (const p of planes) {
				let distance = p.b;
				for (let j = 0; j < values.length; j++)
					distance += values[j] * p.row[j];
				if (distance < worst) {
					worst = distance;
					plane = p;
				}
			}
			if (!plane) break;
			for (let j = 0; j < values.length; j++)
				values[j] -= (worst * plane.row[j]) / plane.norm;
		}
		for (let j = 0; j < cols.length; j++) {
			const c = cols[j],
				v = chains[Math.floor(c / 3)].rotation;
			v.setComponent([0, 2, 1][c % 3], c % 3 === 1 ? -values[j] : values[j]);
		}
	}
	const pos = new Vector3(),
		vel = new Vector3(),
		force = new Vector3(),
		torque = new Vector3();
	const inv = new Quaternion(),
		axis = new Vector3();
	let previous = 0;
	function apply(c) {
		const angle = c.rotation.length();
		c.bone.quaternion.setFromAxisAngle(
			axis.copy(c.rotation).normalize(),
			angle,
		);
	}
	return (dt) => {
		if (dt < 0.0001) return;
		const count = Math.max(4, Math.ceil(dt * 216)),
			step = dt / count;
		for (const c of chains) {
			const parent = chains[c.parent];
			pos.copy(c.point);
			inv.copy(model.quaternion);
			if (parent) {
				pos
					.sub(parent.pivot)
					.applyQuaternion(parent.bone.quaternion)
					.add(parent.pivot);
				inv.multiply(parent.bone.quaternion);
			}
			pos.applyQuaternion(model.quaternion).add(model.position);
			vel.subVectors(pos, c.pos).divideScalar(dt);
			if (!previous) vel.set(0, 0, 0);
			force
				.subVectors(c.velocity, vel)
				.multiplyScalar(2 / (dt + previous))
				.addScaledVector(up, -78)
				.applyQuaternion(inv.invert())
				.addScaledVector(up, 78);
			c.pos.copy(pos);
			c.velocity.copy(vel);
			torque.crossVectors(c.arm, force).multiply(c.gain);
			for (let i = 0; i < count; i++) {
				const t = (i + 0.5) / count;
				c.speed
					.multiplyScalar(1 - step * 2 * c.damping * c.omega)
					.addScaledVector(c.angle, -step * c.omega * c.omega)
					.addScaledVector(c.torque, step * (1 - t))
					.addScaledVector(torque, step * t);
				c.angle.addScaledVector(c.speed, step);
			}
			c.torque.copy(torque);
			const theta = c.angle.length();
			c.rotation
				.copy(c.angle)
				.multiplyScalar(
					(c.limit * Math.tanh(theta / c.limit)) / Math.max(theta, 1e-12),
				);
			if (c.fringe) {
				const inward = Math.min(0, c.rotation.dot(c.axis));
				c.rotation.addScaledVector(
					c.axis,
					(0.004 * Math.tanh(inward / 0.004) - inward) /
						Math.max(c.axis.lengthSq(), 1e-6),
				);
			}
			apply(c);
		}
		contact();
		for (const c of chains) if (c.fringe) apply(c);
		previous = dt;
	};
}
