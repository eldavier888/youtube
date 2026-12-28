/*------------------------------------------------------------------------------
OLD VIDEO RESTORATION (WebGPU)
A small neural network, trained for this extension on the same Creative Commons
scenes as YouTube serves them at 144p-480p and in full HD. It removes interlacing
lines and compression blocks and enlarges 3x (360p -> 1080p). Used by the Enhanced renderer
(video-filters-engine.js) for videos up to 480p; weights: video-restore-model.js.
Without WebGPU, or when the graphics card can't keep up, nothing changes.
------------------------------------------------------------------------------*/
var ImprovedTube = self.ImprovedTube || {};

ImprovedTube.restore = {
	MAX_PIXELS: 900 * 480,

	wanted: function (video) {
		if (ImprovedTube.storage.player_restore_old_videos === false || this.failed || !this.model || !navigator.gpu) return false;
		if (!video || !video.videoWidth || video.videoWidth * video.videoHeight > this.MAX_PIXELS) return false;
		if (this._gaveUpOn && this._gaveUpOn === video.currentSrc) return false;
		const rect = video.getBoundingClientRect();
		return Math.min(rect.height / video.videoHeight, rect.width / video.videoWidth) * (window.devicePixelRatio || 1) > 1.1;
	},
	giveUp: function (video) { this._gaveUpOn = video ? video.currentSrc : null; },

	// cost: time until the graphics card has finished a frame (ms, running average), other programs' work included
	tooSlow: function (frameTime) { return !(this.cost < frameTime * 0.7); },

	// canvas with the restored frame, 'busy', or null (not ready / not possible: draw the plain frame)
	frame: function (video) {
		if (!this.net) { this.load(); return null; }
		if (this.inFlight >= 3) return 'busy';
		try { this.net.run(video, video.videoWidth, video.videoHeight); }
		catch (e) { this.fail(e); return null; }
		this.inFlight++;
		const start = performance.now();
		const done = () => { this.inFlight--; this.cost += (performance.now() - start - this.cost) * 0.1; };
		this.net.device.queue.onSubmittedWorkDone().then(done, done);
		return this.net.canvas;
	},
	fail: function (e) {
		console.warn('[ImprovedTube] Restoration not available:', e);
		this.failed = true; this.net = null;
		if (ImprovedTube.videoFilters) ImprovedTube.videoFilters();
	},
	load: function () {
		if (this._loading) return this._loading;
		return this._loading = ImprovedTube.RestoreNet.create(this.unpack(this.model)).then(net => {
			if (!net) { this.fail('no graphics adapter'); return; }
			this.net = net; this.inFlight = 0; this.cost = 0;
			// driver reset or adapter change: start afresh on the next frame
			net.device.lost.then(() => { if (this.net === net) { this.net = null; this._loading = null; } });
			net.device.addEventListener('uncapturederror', e => this.fail(e.error.message));
			if (ImprovedTube.glVideo) ImprovedTube.glVideo._dirty = true;
		}, e => this.fail(e));
	},
	// 16-bit floats in base64 -> weights and biases of each layer, for cards with and without 16-bit maths
	unpack: function (m) {
		const bytes = Uint8Array.from(atob(m.data), c => c.charCodeAt(0)), half = new Uint16Array(bytes.buffer), full = new Float32Array(half.length);
		for (let i = 0; i < half.length; i++) {
			const h = half[i], e = h >> 10 & 31, f = h & 1023;
			full[i] = (h & 32768 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + f / 1024) : 2 ** -14 * (f / 1024));
		}
		let at = 0;
		const take = n => ({half: half.subarray(at, at + n), full: full.subarray(at, at += n)});
		return {C: m.C, N: m.N, layers: m.sizes.map(sizes => sizes.map(take))};
	}
};

/* The network: 3 -> C channels, N convolutions with a skip over every pair, then 27
   channels = 3x3 output pixels x RGB, added to a bicubic enlargement. */
ImprovedTube.RestoreNet = class {
	static async create(model) {
		const adapter = await navigator.gpu.requestAdapter({powerPreference: 'high-performance'});
		if (!adapter) return null;
		const f16 = adapter.features.has('shader-f16'), max = adapter.limits;
		const device = await adapter.requestDevice({requiredFeatures: f16 ? ['shader-f16'] : [], requiredLimits: {maxStorageBufferBindingSize: max.maxStorageBufferBindingSize, maxBufferSize: max.maxBufferSize}});
		return new this(device, f16, model);
	}

	constructor(d, f16, model) {
		const G = model.C / 4, bytes = f16 ? 2 : 4;
		this.device = d; this.C = model.C; this.N = model.N; this.bytes = bytes;
		this.canvas = new OffscreenCanvas(3, 3);
		this.context = this.canvas.getContext('webgpu');
		this.context.configure({device: d, format: 'rgba8unorm', alphaMode: 'opaque', usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING});
		// weights sit in uniform memory: 3x faster than storage memory (measured, RTX 4070 Ti)
		const common = (f16 ? 'enable f16;' : '') + `alias V=vec4<${f16 ? 'f16' : 'f32'}>;alias M=mat4x4<${f16 ? 'f16' : 'f32'}>;struct P{w:u32,h:u32};@group(0) @binding(0) var<uniform> p:P;@group(0) @binding(2) var<storage,read> b:array<V>;`;
		const pipe = (code, weights) => d.createComputePipeline({layout: 'auto', compute: {entryPoint: 'main', module: d.createShaderModule({code: common + `@group(0) @binding(1) var<uniform> k:array<M,${weights}>;` + code})}});
		/* Interlaced footage (old cameras, TV recordings) has comb lines on everything that moves, and
		   sharpening makes them worse. Where 5 rows in a line alternate bright-dark, blend the rows first.
		   Runs before the network; normal video is left alone (measured: 0.3% of pixels, no visible loss). */
		this.comb = d.createComputePipeline({layout: 'auto', compute: {entryPoint: 'main', module: d.createShaderModule({code: `@group(0) @binding(0) var t:texture_2d<f32>;@group(0) @binding(1) var o:texture_storage_2d<rgba8unorm,write>;
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) g:vec3u){let size=vec2i(textureDimensions(t));let at=vec2i(g.xy);if(at.x>=size.x||at.y>=size.y){return;}
var row:array<vec3f,7>;for(var i=0;i<7;i++){row[i]=textureLoad(t,vec2i(at.x,clamp(at.y+i-3,0,size.y-1)),0).rgb;}
var rise:array<f32,6>;for(var i=0;i<6;i++){rise[i]=dot(row[i+1]-row[i],vec3f(.299,.587,.114))*select(-1.,1.,i%2==0);}
var strength=0.;for(var i=0;i<3;i++){let low=min(min(rise[i],rise[i+1]),min(rise[i+2],rise[i+3]));let high=max(max(rise[i],rise[i+1]),max(rise[i+2],rise[i+3]));strength=max(strength,max(low,-high));}
let k=clamp((strength*255.-4.)/6.,0.,1.);textureStore(o,at,vec4f(mix(row[3],(row[2]+2.*row[3]+row[4])/4.,k),1.));}`})}});
		this.head = pipe(`@group(0) @binding(3) var t:texture_2d<f32>;@group(0) @binding(4) var<storage,read_write> o:array<V>;
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) g:vec3u){if(g.x>=p.w||g.y>=p.h){return;}var a:array<V,${G}>;for(var c=0u;c<${G}u;c++){a[c]=b[c];}
for(var j=0u;j<9u;j++){let q=clamp(vec2i(g.xy)+vec2i(i32(j%3u),i32(j/3u))-1,vec2i(0),vec2i(i32(p.w)-1,i32(p.h)-1));let v=V(vec4f(textureLoad(t,q,0).rgb-.5,0.));for(var c=0u;c<${G}u;c++){a[c]+=k[j*${G}u+c]*v;}}
let i=(g.y*p.w+g.x)*${G}u;for(var c=0u;c<${G}u;c++){o[i+c]=max(a[c],V(0.));}}`, 9 * G);
		const body = skip => pipe(`@group(0) @binding(3) var<storage,read> f:array<V>;@group(0) @binding(4) var<storage,read_write> o:array<V>;${skip?'@group(0) @binding(5) var<storage,read> s:array<V>;':''}
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) g:vec3u){if(g.x>=p.w||g.y>=p.h){return;}var a:array<V,${G}>;for(var c=0u;c<${G}u;c++){a[c]=b[c];}
for(var j=0u;j<9u;j++){let q=vec2u(clamp(vec2i(g.xy)+vec2i(i32(j%3u),i32(j/3u))-1,vec2i(0),vec2i(i32(p.w)-1,i32(p.h)-1)));let n=(q.y*p.w+q.x)*${G}u;
for(var e=0u;e<${G}u;e++){let v=f[n+e];let z=(j*${G}u+e)*${G}u;${Array.from({length:G},(_,c)=>`a[${c}]+=k[z+${c}u]*v;`).join('')}}}
let i=(g.y*p.w+g.x)*${G}u;for(var c=0u;c<${G}u;c++){o[i+c]=max(a[c],V(0.))${skip?'+s[i+c]':''};}}`, 9 * G * G);
		this.plain = body(false); this.skip = body(true);
		this.tail = pipe(`@group(0) @binding(3) var<storage,read> f:array<V>;@group(0) @binding(4) var o:texture_storage_2d<rgba8unorm,write>;@group(0) @binding(5) var t:texture_2d<f32>;
fn cw(x:f32)->vec4f{let A=-.75;let a=1.+x;let c=1.-x;let e=2.-x;return vec4f(((A*a-5.*A)*a+8.*A)*a-4.*A,((A+2.)*x-(A+3.))*x*x+1.,((A+2.)*c-(A+3.))*c*c+1.,((A*e-5.*A)*e+8.*A)*e-4.*A);}
@compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) g:vec3u){if(g.x>=p.w||g.y>=p.h){return;}var a:array<V,7>;for(var c=0u;c<7u;c++){a[c]=b[c];}let mx=vec2i(i32(p.w)-1,i32(p.h)-1);
for(var j=0u;j<9u;j++){let q=vec2u(clamp(vec2i(g.xy)+vec2i(i32(j%3u),i32(j/3u))-1,vec2i(0),mx));let n=(q.y*p.w+q.x)*${G}u;for(var e=0u;e<${G}u;e++){let v=f[n+e];for(var c=0u;c<7u;c++){a[c]+=k[(j*${G}u+e)*7u+c]*v;}}}
var s:array<vec3f,25>;for(var y=0;y<5;y++){for(var x=0;x<5;x++){s[y*5+x]=textureLoad(t,clamp(vec2i(g.xy)+vec2i(x,y)-2,vec2i(0),mx),0).rgb;}}
for(var y=0u;y<3u;y++){for(var x=0u;x<3u;x++){let ox=select(0,-1,x==0u);let oy=select(0,-1,y==0u);let wx=cw(array<f32,3>(2./3.,0.,1./3.)[x]);let wy=cw(array<f32,3>(2./3.,0.,1./3.)[y]);var r=vec3f(0.);
for(var u=0;u<4;u++){for(var v=0;v<4;v++){r+=s[(u+1+oy)*5+min(v+1+ox,4)]*wy[u]*wx[v];}}
let z=y*3u+x;let R=z;let Gc=9u+z;let Bc=18u+z;r+=vec3f(f32(a[R/4u][R%4u]),f32(a[Gc/4u][Gc%4u]),f32(a[Bc/4u][Bc%4u]));textureStore(o,vec2i(i32(g.x*3u+x),i32(g.y*3u+y)),vec4f(clamp(r,vec3f(0.),vec3f(1.)),1.));}}}`, 63 * G);
		this.layers = model.layers.map(layer => layer.map(values => {
			const buffer = d.createBuffer({size: values.full.length * bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.UNIFORM, mappedAtCreation: true});
			if (f16) new Uint16Array(buffer.getMappedRange()).set(values.half); else new Float32Array(buffer.getMappedRange()).set(values.full);
			buffer.unmap();
			return buffer;
		}));
		this.uniform = d.createBuffer({size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST});
	}

	resize(w, h) {
		if (this.w === w && this.h === h) return;
		const d = this.device;
		for (const old of [this.input, this.clean, this.output, ...(this.features || [])]) { if (old) old.destroy(); }
		this.w = w; this.h = h;
		this.canvas.width = w * 3; this.canvas.height = h * 3;
		this.input = d.createTexture({size: [w, h], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT});
		this.clean = d.createTexture({size: [w, h], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING});
		this.output = d.createTexture({size: [w * 3, h * 3], format: 'rgba8unorm', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC});
		this.features = [0, 1, 2].map(() => d.createBuffer({size: w * h * this.C * this.bytes, usage: GPUBufferUsage.STORAGE}));
		d.queue.writeBuffer(this.uniform, 0, new Uint32Array([w, h, 0, 0]));
		const step = (pipeline, layer, ...rest) => [pipeline, d.createBindGroup({layout: pipeline.getBindGroupLayout(0), entries: [{buffer: this.uniform}, {buffer: layer[0]}, {buffer: layer[1]}, ...rest].map((resource, binding) => ({binding, resource}))})];
		const L = this.layers, F = this.features.map(buffer => ({buffer}));
		const views = [this.input, this.clean].map(texture => texture.createView());
		this.steps = [
			[this.comb, d.createBindGroup({layout: this.comb.getBindGroupLayout(0), entries: views.map((resource, binding) => ({binding, resource}))})],
			step(this.head, L[0], views[1], F[0])
		];
		let at = 0; // features 0 and 2 take turns, 1 is in between
		for (let i = 0; i < this.N; i += 2) {
			const next = 2 - at;
			this.steps.push(step(this.plain, L[1 + i], F[at], F[1]), step(this.skip, L[2 + i], F[1], F[next], F[at]));
			at = next;
		}
		this.steps.push(step(this.tail, L[this.N + 1], F[at], this.output.createView(), views[1]));
	}

	run(video, w, h) {
		this.resize(w, h);
		const d = this.device;
		d.queue.copyExternalImageToTexture({source: video}, {texture: this.input}, [w, h]);
		const encoder = d.createCommandEncoder(), pass = encoder.beginComputePass();
		for (const [pipeline, group] of this.steps) {
			pass.setPipeline(pipeline); pass.setBindGroup(0, group);
			pass.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8));
		}
		pass.end();
		encoder.copyTextureToTexture({texture: this.output}, {texture: this.context.getCurrentTexture()}, [w * 3, h * 3]);
		d.queue.submit([encoder.finish()]);
	}
};
