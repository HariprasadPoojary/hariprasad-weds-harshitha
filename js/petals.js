"use strict";

// Each variety has its own petal silhouette and arrangement of petals.
const flowerTypes = [
	{
		// Rose
		colors: ["#ffb9a4", "#ed4266", "#9c1235"],
		shape: "M32 60C17 44 0 31 10 14Q17 1 32 9Q50 0 55 18C61 35 39 45 32 60",
		layers: [6, 5, 4],
	},
	{
		// Marigold
		colors: ["#ffe245", "#ff9608", "#c74604"],
		shape: "M32 62Q24 46 15 28C7 15 14 7 22 12Q24 0 32 9Q41 0 44 12C56 5 54 24 47 30Z",
		layers: [13, 10, 8],
	},
	{
		// Jasmine
		colors: ["#ffffff", "#fffbed", "#e7ad53"],
		shape: "M32 61C30 41 6 12 27 5C47 -2 56 29 32 61",
		layers: [6],
	},
	{
		// Lotus
		colors: ["#e83975", "#ff91b3", "#fff1ca"],
		shape: "M32 61C1 45 27 15 32 2C37 16 63 45 32 61",
		layers: [8, 6],
	},
];

// Reuse these small painted sprites in both animations.
function flowerSprite({ colors, shape, layers }, whole) {
	const sprite = document.createElement("canvas");
	sprite.width = sprite.height = 64;
	const brush = sprite.getContext("2d");
	const outline = new Path2D(shape);
	const fold = new Path2D(
		"M32 59Q10 14 30 9Q19 22 32 59M32 56Q31 29 45 16Q35 33 32 56",
	);
	function petal() {
		const gradient = brush.createLinearGradient(20, 5, 39, 58);
		colors.forEach((color, i) => gradient.addColorStop(i / 2, color));
		brush.fillStyle = gradient;
		brush.fill(outline);
		brush.strokeStyle = "#a24a2555";
		brush.lineWidth = whole ? 1.6 : 1;
		brush.stroke(outline);
		brush.fillStyle = "#fff9ce85";
		brush.fill(fold);
	}
	if (!whole) {
		petal();
		return sprite;
	}
	brush.translate(32, 32);
	layers.forEach((count, layer) => {
		const scale = 0.51 * 0.72 ** layer;
		brush.rotate(0.55);
		for (let i = 0; i < count; i++) {
			brush.rotate((2 * Math.PI) / count);
			brush.save();
			brush.scale(scale, scale);
			brush.translate(-32, -60);
			petal();
			brush.restore();
		}
	});
	brush.beginPath();
	brush.arc(0, 0, 6, 0, Math.PI * 2);
	brush.fillStyle = "#ffcf49";
	brush.fill();
	brush.strokeStyle = "#c17424";
	brush.stroke();
	return sprite;
}

// The ring shares the portrait's transform, including its sticky scroll phase.
function petalRing(canvas, flowers, cursor) {
	const ctx = canvas.getContext("2d");
	if (!ctx) return () => {};
	ctx.setTransform(2, 0, 0, 2, 500, 500);
	const ring = Array.from({ length: 40 }, (_, i) => ({
		angle: (i * Math.PI) / 20,
		phase: Math.random() * Math.PI * 2,
		bloom: i % 5 === 0,
		flower: flowers[i % flowers.length],
		dx: 0,
		dy: 0,
		vx: 0,
		vy: 0,
	}));
	let visible = true,
		orbit = 0,
		burst = 0;
	if ("IntersectionObserver" in window) {
		new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
		}).observe(canvas);
	}
	$(".portrait").addEventListener("click", () => {
		burst = 1;
		for (const p of ring) {
			const kick = 220 + 180 * Math.random();
			p.vx = Math.cos(p.angle + orbit) * kick;
			p.vy = Math.sin(p.angle + orbit) * kick;
		}
	});
	return (time, dt, travel) => {
		if (!visible) return;
		orbit += dt * (0.14 + burst * 1.4) + travel * 0.0008;
		burst *= Math.exp(-2.8 * dt);
		const bounds = cursor.power > 0.02 && canvas.getBoundingClientRect();
		const mouseX =
			bounds && ((cursor.x - bounds.left) * 500) / bounds.width - 250;
		const mouseY =
			bounds && ((cursor.y - bounds.top) * 500) / bounds.height - 250;
		ctx.clearRect(-250, -250, 500, 500);
		for (const p of ring) {
			const wave = time * 1.45 + p.phase;
			const angle = p.angle + orbit + 0.036 * Math.sin(wave);
			const radius =
				174 + 10 * Math.cos(wave) + 5 * Math.sin(angle * 4 + time);
			const x = radius * Math.cos(angle),
				y = radius * Math.sin(angle);
			const dx = x - mouseX,
				dy = y - mouseY;
			const push = bounds
				? cursor.power * Math.max(0, 1 - (dx * dx + dy * dy) / 8100)
				: 0;
			// Spring back to the moving orbit after a fingertip passes.
			const damping = Math.exp(-9 * dt);
			p.vx =
				(p.vx + ((dx - dy * 0.4) * push - p.dx) * 110 * dt) * damping;
			p.vy =
				(p.vy + ((dy + dx * 0.4) * push - p.dy) * 110 * dt) * damping;
			p.dx += p.vx * dt;
			p.dy += p.vy * dt;
			const size = (p.bloom ? 25 : 17) + 4 * Math.cos(wave) + 5 * push;
			ctx.save();
			const offset = Math.min(1, 43 / (Math.hypot(p.dx, p.dy) || 1));
			ctx.translate(x + p.dx * offset, y + p.dy * offset);
			ctx.rotate(angle + Math.sin(wave) + 2 * push);
			ctx.globalAlpha = p.bloom ? 0.95 : 0.78 + 0.18 * Math.cos(wave);
			ctx.drawImage(
				p.bloom ? p.flower.bloom : p.flower.petal,
				-size / 2,
				-size / 2,
				size,
				size,
			);
			ctx.restore();
		}
	};
}

function petalSky(canvas) {
	const ctx = canvas.getContext("2d");
	if (!ctx) return;
	const flowers = flowerTypes.map((type) => ({
		petal: flowerSprite(type, false),
		bloom: flowerSprite(type, true),
	}));
	const petals = [];
	const cursor = { x: 0, y: 0, power: 0, until: 0 };
	const drawRing = petalRing($("#petal-ring"), flowers, cursor);
	const limit = (value) => Math.max(0, Math.min(1, value));
	let width, height, scale, last, frame, nameArea;
	let time = 0,
		easedScroll = scrollY;
	let mouseActive = false,
		shiftX = 0,
		shiftY = 0;

	function resize() {
		const w = Math.max(1, canvas.clientWidth);
		const h = Math.max(1, canvas.clientHeight);
		const ratio = Math.min(
			devicePixelRatio,
			2,
			Math.sqrt(2000000 / (w * h)),
		);
		if (width === w && height === h && scale === ratio) return;
		width = w;
		height = h;
		scale = ratio;
		canvas.width = Math.round(width * scale);
		canvas.height = Math.round(height * scale);
		ctx.setTransform(scale, 0, 0, scale, 0, 0);
		const count = Math.min(
			160,
			Math.max(48, Math.round(Math.sqrt(width * height) / 8.5)),
		);
		// Keep fractional positions through phone rotation and address-bar resizing.
		while (petals.length < count) {
			const i = petals.length;
			petals.push({
				u: (i * 0.618034 + Math.random() * 0.08) % 1,
				v: Math.random(),
				depth: Math.random(),
				phase: Math.random() * 6.28,
				flower: flowers[i % flowers.length],
				bloom: i % 5 === 0,
			});
		}
		petals.length = count;
	}

	// Browsers cancel the pointer when a touch becomes a scroll.
	// Wait for release so that only deliberate touches disturb the petals.
	function point(event) {
		const touch = event.pointerType === "touch";
		if (touch && event.type !== "pointerup") return;
		if (
			event.type === "pointermove" &&
			event.clientX === cursor.x &&
			event.clientY === cursor.y
		)
			return;
		cursor.x = event.clientX;
		cursor.y = event.clientY;
		mouseActive = event.pointerType === "mouse";
		cursor.until = performance.now() + (touch ? 900 : 1800);
	}
	addEventListener("pointerdown", point, { passive: true });
	addEventListener("pointermove", point, { passive: true });
	addEventListener("pointerup", point, { passive: true });
	document.documentElement.addEventListener("pointerleave", (e) => {
		if (e.pointerType === "mouse") cursor.until = 0;
	});
	addEventListener("resize", resize);

	const star = new Path2D("M0 -8Q1 -1 6 0Q1 1 0 8Q-1 1 -6 0Q-1 -1 0 -8");
	function glimmer(x, y, light) {
		if (light < 0.05) return;
		ctx.save();
		ctx.translate(x, y);
		ctx.scale(light, light);
		ctx.globalAlpha = light;
		ctx.fillStyle = "#ffad17";
		ctx.fill(star);
		ctx.scale(0.6, 0.6);
		ctx.fillStyle = "#fffbea";
		ctx.fill(star);
		ctx.restore();
	}

	function draw(now) {
		frame = requestAnimationFrame(draw);
		const dt = Math.min(0.05, (now - last) / 1000);
		last = now;
		time += dt;
		const ease = 1 - Math.exp(-7 * dt);
		// Ease toward the page position so even a fast flick travels its full distance.
		const travel = (scrollY - easedScroll) * ease;
		easedScroll += travel;
		cursor.power += ((now < cursor.until ? 1 : 0) - cursor.power) * ease;
		// Only the mouse tilts the whole field. A tap affects nearby petals.
		const tilt = mouseActive ? cursor.power : 0;
		shiftX += ((cursor.x / width - 0.5) * tilt - shiftX) * ease;
		shiftY += ((cursor.y / height - 0.5) * tilt - shiftY) * ease;
		const reach = Math.max(155, Math.min(270, width * 0.25));
		drawRing(time, dt, travel);
		ctx.clearRect(0, 0, width, height);
		for (const p of petals) {
			const d = p.depth;
			const sway = p.phase + time * (0.45 + 0.48 * d);
			p.v +=
				((14 + 28 * d) * dt - travel * (0.09 + 0.38 * d)) /
				(height + 60);
			p.v -= Math.floor(p.v);
			const x =
				p.u * width + (Math.sin(sway) * 0.48 - shiftX) * (20 + 54 * d);
			const y = p.v * (height + 60) - 30 - shiftY * 60 * d;
			const dx = cursor.x - x,
				dy = cursor.y - y;
			const pull =
				cursor.power * limit(1 - (dx * dx + dy * dy) / (reach * reach));
			p.x = x + pull * (0.28 * dx - 0.24 * dy);
			p.y = y + pull * (0.28 * dy + 0.24 * dx);
			p.angle = sway * (d > 0.5 ? 1.35 : -1.6) + pull * 1.7;
			p.size =
				(8 + d * 14 + pull * 4 + (p.bloom ? 6 : 0)) *
				(width < 600 ? 0.85 : 1);
			// Keep the names legible while preserving the brighter clusters at the sides.
			const edge = Math.abs(p.x / width - 0.5);
			const fade = limit(Math.min(p.y + 15, height + 15 - p.y) / 48);
			const side = limit((edge - 0.19) * 3.8);
			p.alpha = fade * limit(0.18 + 0.72 * side + 0.38 * pull);
			if (nameArea) {
				const gap = Math.max(
					nameArea.left - p.x,
					p.x - nameArea.right,
					nameArea.top - p.y,
					p.y - nameArea.bottom,
				);
				p.alpha *= limit((gap - 6) / 24);
			}
			ctx.save();
			ctx.translate(p.x, p.y);
			ctx.rotate(p.angle);
			ctx.globalAlpha = p.alpha * (0.68 + 0.32 * p.depth);
			const w = p.bloom
				? p.size
				: p.size * (0.46 + 0.54 * Math.abs(Math.cos(p.angle * 1.32)));
			ctx.drawImage(
				p.bloom ? p.flower.bloom : p.flower.petal,
				-w / 2,
				-p.size / 2,
				w,
				p.size,
			);
			ctx.restore();
			const shimmer = Math.max(0, Math.sin(time * 2 + p.phase)) ** 12;
			glimmer(p.x + w * 0.28, p.y - p.size * 0.28, shimmer * p.alpha);
		}
		glimmer(cursor.x, cursor.y, cursor.power);
		ctx.globalAlpha = 1;
	}
	function resume() {
		cancelAnimationFrame(frame);
		if (document.hidden) return;
		last = performance.now();
		easedScroll = scrollY;
		frame = requestAnimationFrame(draw);
	}
	document.addEventListener("visibilitychange", resume);
	resize();
	resume();
	return (bounds) => {
		nameArea = bounds;
	};
}
