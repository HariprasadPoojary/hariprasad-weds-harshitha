"use strict";

// Distances are in bowl widths (about 18 cm), time in seconds.
// a and b are the chain and bowl angles measured rightward from vertical.
function lampModel(side) {
	const g = 9.81 / 0.18,
		r = 0.74,
		inertia = r * r + 0.28 ** 2;
	const k = Math.PI / 0.84;
	const sloshFreq2 = g * k * Math.tanh(k * 0.085);
	let length = 2,
		a = 0,
		b = 0,
		u = 0,
		v = 0;
	let surface = 0,
		flow = 0,
		time = 0;

	function resize(next) {
		// Preserve lateral displacement and speed when sticky scrolling
		// changes the visible chain length. Don't inject a second impulse.
		const ratio = (length + r) / (next + r);
		a *= ratio;
		u *= ratio;
		length = next;
	}

	function push() {
		const coupling = r * Math.cos(a - b);
		const speed = length * u * Math.cos(a) + r * v * Math.cos(b);
		const natural = Math.sqrt(g / (length + r));
		const offset = length * Math.sin(a) + r * Math.sin(b);
		const limit = Math.min(
			2.8,
			natural * Math.sqrt(Math.max(0, 0.92 - offset * offset)),
		);
		const impulse =
			side *
			Math.max(0, Math.min(2.8, 0.86 * natural, limit - side * speed));
		const dv =
			(impulse * ((r + 0.065) * Math.cos(b) - coupling * Math.cos(a))) /
			(inertia - coupling * coupling);
		u += (impulse * Math.cos(a) - coupling * dv) / length;
		v += dv;
		flow += (impulse * sloshFreq2) / g;
	}

	function step(dt) {
		time += dt;
		// Solve the two coupled torque equations, including pivot friction
		// and a light breeze. The bowl's mass is concentrated near the rim.
		const sin = Math.sin(a - b),
			coupling = r * Math.cos(a - b);
		const breeze =
			0.72 * Math.sin(time * 1.31 + side) + 0.2 * Math.sin(time * 2.16);
		const friction = 0.31 * (v - u);
		const chainForce =
			-g * Math.sin(a) -
			r * v * v * sin -
			2.17 * length * u +
			friction / length +
			breeze;
		const torque =
			-g * r * Math.sin(b) +
			length * r * u * u * sin -
			2.17 * inertia * v -
			friction +
			breeze * r;
		const beta =
			(torque - coupling * chainForce) / (inertia - coupling * coupling);
		const alpha = (chainForce - coupling * beta) / length;
		// First lateral sloshing mode, forced by the acceleration of the bowl.
		const ax =
			length * (alpha * Math.cos(a) - u * u * Math.sin(a)) +
			r * (beta * Math.cos(b) - v * v * Math.sin(b));
		flow += (sloshFreq2 * (b + ax / g - surface) - 5.4 * flow) * dt;
		surface += flow * dt;
		u += alpha * dt;
		v += beta * dt;
		a += u * dt;
		b += v * dt;
		return surface;
	}

	function edge(sign) {
		const x = 0.45 * sign,
			y = 0.72;
		const dx = x * Math.cos(b) + y * Math.sin(b);
		const dy = y * Math.cos(b) - x * Math.sin(b);
		return {
			x: length * Math.sin(a) + dx,
			y: length * Math.cos(a) + dy,
			vx: length * u * Math.cos(a) + v * dy,
			vy: -length * u * Math.sin(a) - v * dx,
		};
	}
	return {
		g,
		resize,
		push,
		step,
		edge,
		get chain() {
			return a;
		},
		get bowl() {
			return b;
		},
	};
}

function wireLamp(button) {
	const pendant = button.querySelector(".pendant");
	const bowl = pendant.querySelector("svg");
	const flames = [...bowl.querySelectorAll(".fire")];
	const right = button.classList.contains("right");
	const model = lampModel(right ? -1 : 1);

	// Free drops belong to the section, not the moving or sticky lamp.
	const layer = document.createElement("div");
	layer.className = right ? "oil-layer right" : "oil-layer";
	layer.setAttribute("aria-hidden", "true");
	$("#invitation").append(layer);
	const beads = [-1, 1].map((sign) => ({
		sign,
		volume: 0,
		node: null,
	}));
	const falling = [];
	let width = 1,
		lastTime,
		remainder = 0,
		active = false,
		frame;
	const dt = 1 / 180;

	function makeDrop() {
		const node = document.createElement("i");
		node.className = "oil";
		layer.append(node);
		return node;
	}
	function place(node, x, y, diameter, stretch) {
		node.style.transform =
			"translate(" +
			x * width +
			"px," +
			y * width +
			"px) translate(-50%,-50%) scale(" +
			diameter / Math.sqrt(stretch) +
			"," +
			diameter * stretch +
			")";
	}

	function step() {
		const slope = model.step(dt);
		for (const drop of falling) {
			drop.age += dt;
			drop.x += drop.vx * dt;
			drop.y += (drop.vy + 0.5 * model.g * dt) * dt;
			drop.vy += model.g * dt;
		}
		for (const bead of beads) {
			// Overflow scales with head above the rim to the 3/2 power.
			// A bead clings until its weight overcomes surface tension.
			const head = Math.max(0, -0.45 * bead.sign * slope - 0.025);
			if (head > 0) bead.volume += 670 * head ** 1.5 * dt;
			else bead.volume = Math.max(0, bead.volume - 2 * dt);
			if (bead.volume < 1) continue;
			const rim = model.edge(bead.sign);
			const outflow = 0.68 * Math.sqrt(2 * model.g * head);
			falling.push({
				node: bead.node || makeDrop(),
				age: 0,
				x: rim.x,
				y: rim.y + 0.094,
				vx: rim.vx + bead.sign * outflow,
				vy: rim.vy + 0.25 * outflow,
			});
			bead.node = null;
			bead.volume -= 1;
		}
	}

	function paint() {
		pendant.style.transform = "rotate(" + -model.chain + "rad)";
		bowl.style.transform = "rotate(" + (model.chain - model.bowl) + "rad)";
		// Keep each flame attached to its wick and pointing upward.
		for (const flame of flames) flame.style.rotate = model.bowl + "rad";
		for (const bead of beads) {
			if (bead.volume < 0.001) {
				bead.node?.remove();
				bead.node = null;
				continue;
			}
			if (!bead.node) bead.node = makeDrop();
			const rim = model.edge(bead.sign);
			const size = Math.cbrt(bead.volume);
			place(
				bead.node,
				rim.x,
				rim.y + 0.094 * size,
				size,
				1 + 0.55 * bead.volume,
			);
		}
		for (let i = falling.length - 1; i >= 0; i--) {
			const drop = falling[i];
			if (drop.age >= 0.43) {
				drop.node.remove();
				falling.splice(i, 1);
				continue;
			}
			// The elongated bead rounds out just after it breaks free.
			const stretch = 1 + 0.55 * Math.exp(-24 * drop.age);
			place(drop.node, drop.x, drop.y, 1, stretch);
			drop.node.style.opacity = Math.min(1, (0.43 - drop.age) / 0.13);
		}
	}

	function tick(now) {
		if (!active) return;
		// Fixed substeps keep the same swing and spill on 60 and 120 Hz displays.
		remainder += Math.min(0.1, (now - (lastTime ?? now)) / 1000);
		lastTime = now;
		while (remainder >= dt) {
			step();
			remainder -= dt;
		}
		paint();
		frame = requestAnimationFrame(tick);
	}
	button.addEventListener("click", () => model.push());
	return (chain, size, visible) => {
		width = size;
		model.resize(Math.max(0.35, chain / size));
		if (active === visible) return;
		active = visible;
		if (active) {
			lastTime = undefined;
			frame = requestAnimationFrame(tick);
		} else {
			cancelAnimationFrame(frame);
			for (const bead of beads) {
				bead.volume = 0;
				bead.node = null;
			}
			layer.replaceChildren();
			falling.length = 0;
		}
	};
}

function wirePalm(tree) {
	const svg = tree.querySelector("svg");
	const trunk = tree.querySelector(".trunk");
	const rings = tree.querySelector(".rings");
	const crown = tree.querySelector(".crown");
	const east = tree.classList.contains("east");
	const positions = [
		[-13, 5, -50],
		[13, 5, 48],
		[1, 6, 10],
		[-8, 15, 20],
		[8, 15, -17],
		[0, 12, -8],
	];
	const nuts = positions.map(([x, y, angle]) => {
		const fruit = document.createElementNS(svg.namespaceURI, "use");
		fruit.setAttribute("href", "#nut");
		fruit.setAttribute(
			"transform",
			"translate(" + x + " " + y + ") rotate(" + angle + ")",
		);
		crown.append(fruit);
		return { fruit, x, y, angle };
	});
	let bend = 0,
		velocity = 0,
		pointer = null,
		destination = 0;
	let start,
		frame,
		last,
		lastDrop = -Infinity,
		moved = false;
	const fallen = [];
	const apex = east ? 72 : 65;

	function paint() {
		// The trunk flexes more towards the tip. Both edges and bark
		// marks follow the same curve, anchored outside the bottom corner.
		const xs = (t) =>
			-13 + (apex + 13) * t + 7 * Math.sin(Math.PI * t) + bend * t * t;
		const ys = (t) => 273 - 198 * t + bend * 0.26 * t * t;
		const left = [],
			right = [],
			marks = [];
		for (let i = 0; i <= 32; i++) {
			const t = i / 32,
				x = xs(t),
				y = ys(t),
				radius = 7.1 - 3.3 * t + 0.4 * Math.sin(i * 17);
			left.push([x - radius, y - 1.8]);
			right.push([x + radius, y + 1.8]);
			marks.push(
				"M" +
					(x - radius) +
					" " +
					(y - 1.8) +
					"q" +
					radius +
					" 4 " +
					2 * radius +
					" 3.6",
			);
		}
		trunk.setAttribute(
			"d",
			"M" + left.concat(right.reverse()).join("L") + "Z",
		);
		rings.setAttribute("d", marks.join(""));
		crown.setAttribute(
			"transform",
			"translate(" +
				xs(1) +
				" " +
				ys(1) +
				") rotate(" +
				((east ? -5 : 2) + bend * 0.53) +
				")",
		);
	}
	function release() {
		const now = performance.now();
		if (now - lastDrop < 340) return;
		const nut = nuts.find((item) => !item.busy);
		if (!nut) return;
		lastDrop = now;
		nut.busy = true;
		const origin = new DOMPoint(nut.x, nut.y).matrixTransform(
			crown.transform.baseVal.consolidate().matrix,
		);
		const fruit = nut.fruit.cloneNode();
		svg.append(fruit);
		nut.fruit.style.opacity = 0;
		fallen.push({
			fruit,
			nut,
			x: origin.x,
			y: origin.y,
			angle: nut.angle,
			vx: Math.max(-42, Math.min(70, velocity * 0.42)),
			vy: 0,
			spin: 250 + Math.random() * 240,
			age: 0,
			bounces: 0,
		});
	}
	function tick(now) {
		frame = 0;
		const elapsed = Math.min(0.06, (now - last) / 1000);
		last = now;
		// Damped spring for the tree, ballistic fall and a soft landing for each coconut.
		for (let remaining = elapsed; remaining > 0; remaining -= 1 / 180) {
			const dt = Math.min(1 / 180, remaining);
			velocity +=
				(pointer === null
					? -170 * bend - 5.1 * velocity
					: 410 * (destination - bend) - 25 * velocity) * dt;
			bend += velocity * dt;
			for (const fruit of fallen) {
				fruit.age += dt;
				fruit.vy += 760 * dt;
				fruit.x += fruit.vx * dt;
				fruit.y += fruit.vy * dt;
				fruit.angle += fruit.spin * dt;
				if (fruit.y >= 252) {
					fruit.y = 252;
					fruit.vy = fruit.bounces++ < 2 ? -fruit.vy * 0.33 : 0;
					fruit.vx *= 0.62;
					fruit.spin *= 0.57;
				}
			}
		}
		paint();
		for (let i = fallen.length - 1; i >= 0; i--) {
			const drop = fallen[i];
			drop.fruit.setAttribute(
				"transform",
				"translate(" +
					drop.x +
					" " +
					drop.y +
					") rotate(" +
					drop.angle +
					") scale(1.13)",
			);
			drop.fruit.style.opacity = Math.min(1, (1.75 - drop.age) * 3);
			if (drop.age >= 1.75) {
				drop.fruit.remove();
				fallen.splice(i, 1);
				drop.nut.fruit.style.opacity = 1;
				drop.nut.fruit.animate([{ opacity: 0 }, { opacity: 1 }], {
					duration: 1000,
				});
				drop.nut.busy = false;
			}
		}
		if (
			pointer !== null ||
			fallen.length ||
			Math.abs(velocity) + Math.abs(bend) > 0.1
		)
			frame = requestAnimationFrame(tick);
	}
	function wake() {
		if (!frame) {
			last = performance.now();
			frame = requestAnimationFrame(tick);
		}
	}
	function shake() {
		velocity = velocity < 0 ? -285 : 285;
		release();
		wake();
	}
	tree.addEventListener("preview", () => {
		velocity = 88;
		wake();
	});
	tree.addEventListener("pointerdown", (e) => {
		if (!e.isPrimary || e.button !== 0) return;
		pointer = e.pointerId;
		tree.setPointerCapture(pointer);
		start = e.clientX;
		moved = false;
		destination = bend;
		wake();
	});
	tree.addEventListener("pointermove", (e) => {
		if (e.pointerId !== pointer) return;
		const dx = e.clientX - start;
		if (!moved && Math.abs(dx) < 5) return;
		moved = true;
		const next = Math.max(
			-24,
			Math.min(
				24,
				((east ? -1 : 1) * dx * 170) /
					tree.getBoundingClientRect().width,
			),
		);
		if (Math.abs(next) > 8 && Math.abs(destination) <= 8) release();
		destination = next;
	});
	tree.addEventListener("pointerup", (e) => {
		if (e.pointerId !== pointer) return;
		pointer = null;
		if (!moved) shake();
		else if (performance.now() - lastDrop > 600) release();
	});
	tree.addEventListener("lostpointercapture", (e) => {
		if (e.pointerId === pointer) pointer = null;
	});
	tree.addEventListener("click", (e) => {
		if (e.detail === 0) shake();
	});
	paint();
}

function wireGreetings() {
	const template = $("#greeting-art");
	const visitors = new Map();
	function wave(button) {
		const role = button.dataset.field;
		const previous = visitors.get(role);
		if (previous) {
			previous.parentElement.classList.remove("waving");
			previous.remove();
		}
		const guest = template.content.firstElementChild.cloneNode(true);
		guest.classList.add(role);
		button.classList.add("waving");
		button.append(guest);
		visitors.set(role, guest);
		guest.addEventListener("animationend", (event) => {
			if (
				event.animationName !== "peek-out" ||
				visitors.get(role) !== guest
			)
				return;
			guest.remove();
			button.classList.remove("waving");
			visitors.delete(role);
		});
	}
	document.querySelectorAll(".name-trigger").forEach((button) => {
		button.addEventListener("click", () => wave(button));
	});
	return () =>
		document.querySelectorAll(".cover .name-trigger").forEach(wave);
}

// Unroll over the rendered page. The welcome wave never simulates a click.
async function openLetter(welcome) {
	const loader = $("#loading");
	const invitation = $("#invitationPage");
	invitation.inert = true;
	invitation.hidden = false;
	window.scrollTo({ top: 0, behavior: "instant" });
	const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
	const picture = $(".coast img");
	const artwork = picture.decode
		? picture.decode().catch(() => {})
		: Promise.resolve();
	await Promise.all([wait(500), Promise.race([artwork, wait(1500)])]);
	loader.classList.add("opening");
	// A fallback avoids trapping guests if a browser suppresses CSS animations.
	await Promise.race([
		new Promise((resolve) => {
			loader.addEventListener("animationend", (event) => {
				if (event.animationName === "unfurl") resolve();
			});
		}),
		wait(2200),
	]);
	loader.hidden = true;
	document.documentElement.classList.remove("unsealing");
	invitation.inert = false;
	welcome();
	playHints();
}

// Slightly detuned modes beat together as the brighter overtones fade.
let bellAudio;
function ringBell(pitch, strength = 1) {
	const Audio = window.AudioContext || window.webkitAudioContext;
	if (!Audio) return;
	bellAudio ??= new Audio();
	if (bellAudio.state !== "running") bellAudio.resume().catch(() => {});
	const now = bellAudio.currentTime;
	for (const [ratio, level, decay] of [
		[0.5, 0.03, 1.7],
		[1, 0.105, 2.8],
		[1.004, 0.045, 2.1],
		[1.2, 0.032, 1.6],
		[1.51, 0.038, 1.2],
		[2.03, 0.05, 0.86],
		[2.74, 0.024, 0.45],
		[4.16, 0.018, 0.17],
		[6.3, 0.012, 0.06],
	]) {
		const mode = bellAudio.createOscillator();
		const gain = bellAudio.createGain();
		mode.frequency.value = pitch * ratio;
		gain.gain.setValueAtTime(0, now);
		gain.gain.linearRampToValueAtTime(level * strength, now + 0.004);
		gain.gain.exponentialRampToValueAtTime(0.00001, now + decay);
		mode.connect(gain).connect(bellAudio.destination);
		mode.start(now);
		mode.stop(now + decay);
	}
}

function wireBell(button, pitch, direction) {
	const mount = button.parentElement;
	const speed = pitch > 800 ? 11 : 9;
	let angle = 0,
		velocity = 0,
		last = 0,
		frame = 0;
	let pointer = null,
		startX,
		startAngle,
		length,
		dragging = false;
	let lastStrike, strikeAngle;
	function swing(now) {
		const dt = Math.min(0.032, (now - last) / 1000);
		last = now;
		if (!dragging) {
			velocity -= (speed * speed * Math.sin(angle) + 4.6 * velocity) * dt;
			angle += velocity * dt;
		}
		if (!dragging && Math.abs(angle) < 0.004 && Math.abs(velocity) < 0.04) {
			angle = velocity = frame = 0;
			button.style.transform = "";
			mount.classList.remove("swinging");
			return;
		}
		button.style.transform = "rotate(" + angle + "rad)";
		frame = dragging ? 0 : requestAnimationFrame(swing);
	}
	function wake() {
		if (frame) return;
		mount.classList.add("swinging");
		last = performance.now();
		frame = requestAnimationFrame(swing);
	}
	function strike() {
		velocity = direction * speed * 0.43;
		strikeAngle = angle;
		lastStrike = performance.now();
		wake();
		ringBell(pitch);
	}
	button.addEventListener("preview", () => {
		velocity = direction * speed * 0.25;
		wake();
	});
	button.addEventListener("pointerdown", (event) => {
		if (pointer !== null || event.button !== 0) return;
		pointer = event.pointerId;
		button.setPointerCapture(pointer);
		startX = event.clientX;
		startAngle = angle;
		length = mount.getBoundingClientRect().height * 0.78;
		strike();
	});
	button.addEventListener("pointermove", (event) => {
		if (pointer !== event.pointerId) return;
		const dx = event.clientX - startX;
		if (!dragging && Math.abs(dx) < 4) return;
		dragging = true;
		angle = Math.max(-0.46, Math.min(0.46, startAngle - dx / length));
		velocity = 0;
		wake();
		// A deliberate change of swing rings again, without buzzing on every pixel.
		if (
			Math.abs(angle - strikeAngle) > 0.19 &&
			performance.now() - lastStrike > 160
		) {
			strikeAngle = angle;
			lastStrike = performance.now();
			ringBell(pitch, 0.66);
		}
	});
	function release(event) {
		if (pointer !== event.pointerId) return;
		pointer = null;
		dragging = false;
		wake();
		// Some touch browsers only unlock Web Audio on release.
		if (bellAudio?.state === "suspended")
			bellAudio.resume().catch(() => {});
	}
	for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
		button.addEventListener(type, release);
	}
	button.addEventListener("click", (event) => {
		if (event.detail === 0) strike();
		else if (bellAudio?.state === "suspended")
			bellAudio.resume().catch(() => {});
	});
}

// Separate the painted bells from their paper as the picture source changes.
function wireBells(coast) {
	const picture = coast.querySelector("img");
	// Pivot, half width, bottom and silhouette in each painting's pixel coordinates.
	// The right-hand outlines are measured from the last 385 pixels.
	const portrait = [
		[
			111,
			76,
			34,
			200,
			"M106 76H115V114Q122 120 118 127Q132 132 129 145L133 164Q142 171 143 178Q142 183 118 184Q120 192 111 198Q101 192 104 184Q80 183 79 178Q78 172 89 164L93 145Q89 132 104 127Q99 120 106 114Z",
		],
		[
			169,
			92,
			23,
			188,
			"M166 92H172V130Q177 133 174 139Q182 141 181 153L184 165Q191 169 189 174L173 177Q175 181 169 186Q162 181 164 177L148 174Q146 169 153 165L157 153Q154 142 164 139Q160 133 166 130Z",
		],
		[
			216,
			91,
			23,
			175,
			"M212 91H219V115Q224 119 221 125Q230 129 228 138L231 151Q238 156 236 159L220 162Q222 167 216 172Q209 168 211 162L195 159Q193 155 200 151L203 138Q202 128 211 125Q207 119 212 115Z",
		],
		[
			276,
			64,
			35,
			212,
			"M272 109H280V125Q288 130 283 139Q298 144 295 158L300 177Q310 184 308 191Q301 195 282 195Q285 202 276 210Q266 204 269 196Q246 194 243 190Q242 185 253 177L257 158Q253 143 269 139Q264 131 272 125Z",
			109,
		],
	];
	const landscape = [
		[
			140,
			91,
			43,
			230,
			"M135 91H145V126Q154 130 148 143Q168 148 164 165L169 188Q181 197 180 205Q174 211 147 212Q151 220 140 228Q129 220 132 212Q104 211 100 205Q99 197 111 188L116 165Q112 148 132 143Q126 130 135 126Z",
		],
		[
			213,
			100,
			30,
			222,
			"M209 100H217V148Q224 152 220 161Q231 165 229 177L234 193Q242 199 240 204L218 209Q221 214 213 220Q205 216 207 209L186 205Q183 200 192 193L197 177Q194 165 206 161Q202 152 209 148Z",
		],
		[
			168,
			96,
			30,
			202,
			"M164 96H172V127Q179 131 175 139Q187 142 184 155L189 173Q197 179 196 185L174 189Q176 195 168 200Q160 195 162 189L140 185Q139 179 147 173L152 155Q149 142 161 139Q157 131 164 127Z",
		],
		[
			249,
			52,
			44,
			249,
			"M244 121H253V141Q264 147 257 159Q276 165 273 182L279 206Q292 215 289 225Q282 230 256 231Q260 239 249 247Q237 240 241 231Q214 230 208 225Q205 216 219 206L224 182Q221 165 240 159Q234 147 244 141Z",
			121,
		],
	];
	const mounts = [
		"large left",
		"small left",
		"small right",
		"large right",
	].map((name, i) => {
		const mount = document.createElement("div");
		mount.className = "bell-mount";
		mount.hidden = true;
		const button = document.createElement("button");
		button.className = "bell";
		button.type = "button";
		button.title = "Tap or drag to ring";
		button.dataset.knTitle = "ಬಾರಿಸಲು ತಟ್ಟಿ ಅಥವಾ ಎಳೆಯಿರಿ";
		button.dataset.knAriaLabel = [
			"ಎಡದ ದೊಡ್ಡ ಗಂಟೆ ಬಾರಿಸಿ", "ಎಡದ ಸಣ್ಣ ಗಂಟೆ ಬಾರಿಸಿ",
			"ಬಲದ ಸಣ್ಣ ಗಂಟೆ ಬಾರಿಸಿ", "ಬಲದ ದೊಡ್ಡ ಗಂಟೆ ಬಾರಿಸಿ",
		][i];
		button.setAttribute("aria-label", "Ring the " + name + " bell");
		const paper = document.createElement("canvas");
		const brass = document.createElement("canvas");
		button.append(brass);
		mount.append(paper, button);
		coast.append(mount);
		wireBell(
			button,
			[587.33, 880, 987.77, 659.26][i],
			i === 0 || i === 2 ? 1 : -1,
		);
		return { mount, paper, brass };
	});
	function place() {
		const { naturalWidth: w, naturalHeight: h } = picture;
		const layout = w === 864 ? portrait : landscape;
		layout.forEach(([x, y, radius, bottom, outline, leafTip], i) => {
			const { mount, paper, brass } = mounts[i];
			const left = x - radius + (i < 2 ? 0 : w - 385);
			const shape = new Path2D(outline);
			for (const canvas of [paper, brass]) {
				canvas.width = 2 * radius;
				canvas.height = bottom - y;
				const ctx = canvas.getContext("2d");
				ctx.translate(radius - x, -y);
				// A slightly wider mask covers the painted edges with blank parchment.
				ctx.fill(shape);
				if (canvas === paper) {
					ctx.filter = "blur(2px)";
					ctx.lineWidth = 7;
					ctx.stroke(shape);
					ctx.filter = "none";
				}
				ctx.globalCompositeOperation = "source-in";
				ctx.drawImage(
					picture,
					left,
					y + (canvas === paper ? 185 : 0),
					canvas.width,
					canvas.height,
					x - radius,
					y,
					canvas.width,
					canvas.height,
				);
			}
			// The long right chain crosses a leaf. Extend its veins behind the links.
			if (leafTip) {
				const ground = paper.getContext("2d");
				const links = brass.getContext("2d");
				ground.globalCompositeOperation =
					links.globalCompositeOperation = "source-over";
				const height = leafTip - y;
				ground.beginPath();
				ground.moveTo(x - 5, y);
				ground.lineTo(x + 5, y);
				ground.lineTo(x + 5, leafTip - 4);
				ground.lineTo(x, leafTip + 5);
				ground.lineTo(x - 5, leafTip - 4);
				ground.clip();
				ground.drawImage(
					picture,
					left + radius + 5,
					y,
					5,
					height - 6,
					x - 5,
					y,
					10,
					height + 5,
				);
				const step = height / 5;
				for (let n = 0; n < 5; n++) {
					links.beginPath();
					links.ellipse(
						x,
						y + step * (n + 0.5),
						n % 2 ? 1 : 2.6,
						step * 0.55,
						0,
						0,
						Math.PI * 2,
					);
					links.strokeStyle = "#65370c";
					links.lineWidth = 2.6;
					links.stroke();
					links.strokeStyle = "#e19736";
					links.lineWidth = 1;
					links.stroke();
				}
			}
			mount.style.cssText = `left:${(100 * left) / w}%;top:${(100 * y) / h}%;width:${(200 * radius) / w}%;height:${(100 * (bottom - y)) / h}%`;
			mount.hidden = false;
		});
	}
	picture.addEventListener("load", place);
	if (picture.complete && picture.naturalWidth) place();
}

function wireScenery(hero) {
	wireBells(hero.querySelector(".coast"));
	hero.querySelectorAll(".palm").forEach(wirePalm);
	const river = hero.querySelector(".river-touch");
	const lastTap = new Map();
	hero.addEventListener("click", scatter);
	river.addEventListener("preview", scatter);
	function scatter(event) {
		if (event.target.closest("a, .palm, .bell, .name-trigger")) return;

		const target = event.target.closest("button") || event.target;
		const water = target === river;
		const surface = water ? river : hero;
		const bounds = surface.getBoundingClientRect();
		const preview = event.type === "preview";
		const rect = preview
			? hero.querySelector(".ferry").getBoundingClientRect()
			: target.getBoundingClientRect();
		// Convert viewport coordinates back to local space after the coastal zoom.
		const x =
			(((event.detail ? event.clientX : rect.left + rect.width / 2) -
				bounds.left) *
				surface.offsetWidth) /
			bounds.width;
		const y =
			(((event.detail
				? event.clientY
				: preview
					? rect.bottom + 3
					: rect.top + rect.height / 2) -
				bounds.top) *
				surface.offsetHeight) /
			bounds.height;
		if (performance.now() - (lastTap.get(water) ?? -Infinity) < 100) return;
		lastTap.set(water, performance.now());
		const palette = ["#ee91a7", "#d74c66", "#eab02f", "#f28533"];
		for (let i = 0; i < (preview ? 2 : water ? 4 : 15); i++) {
			const piece = document.createElement("i");
			piece.className = water ? "wave" : "scattered";
			piece.setAttribute("aria-hidden", "true");
			piece.style.left = x + "px";
			piece.style.top = y + "px";
			surface.append(piece);
			let animation;
			if (water) {
				animation = piece.animate(
					[
						{
							transform: "translate(-50%,-50%) scale(.05)",
							opacity: 0,
						},
						{ opacity: 1, offset: 0.12 },
						{
							transform: "translate(-50%,-50%) scale(1.45)",
							opacity: 0,
						},
					],
					{
						duration: preview ? 1050 : 1450,
						delay: i * 190,
						easing: "ease-out",
						fill: "both",
					},
				);
			} else {
				piece.style.fontSize = 7 + Math.random() * 7 + "px";
				piece.style.setProperty("--shade", palette[i % palette.length]);
				const distance = Math.min(185, bounds.width * 0.34);
				const dx = distance * (Math.random() * 2 - 1);
				const lift = distance * (0.36 + Math.random());
				const spin = (Math.random() - 0.5) * 920;
				const frames = Array.from({ length: 21 }, (_, step) => {
					const t = step / 20;
					const px = dx * t * (2 - t) + 8 * Math.sin(t * 9);
					const py = t * (t * distance * 1.35 - lift * 1.7);
					return {
						transform:
							"translate(" +
							px +
							"px," +
							py +
							"px) rotate(" +
							spin * t +
							"deg) rotateY(" +
							540 * t +
							"deg)",
						opacity: Math.min(1, (1 - t) * 3),
					};
				});
				animation = piece.animate(frames, {
					duration: 1200 + Math.random() * 730,
					fill: "both",
				});
			}
			animation.onfinish = () => piece.remove();
		}
	}
}
