// Refraction, reflected light and moving clouds inside a small glass sphere.
// A single texture, a single triangle and no external resources.
const VERTEX = `
attribute vec2 p;
varying vec2 at;
void main() { gl_Position = vec4(p,0.,1.); at=p; }
`;

const FRAGMENT = `
precision highp float;
varying vec2 at;
uniform sampler2D grain;
uniform float t;
uniform vec2 tilt;
uniform vec3 tint;
uniform float energy;

mat2 turn(float a) { return mat2(cos(a), -sin(a), sin(a), cos(a)); }
float cloud(vec2 p) {
  float sum = .0;
  float strength = .53;
  mat2 rot = mat2(1.7,1.22,-1.22,1.7);
  for(int i=0; i<5; i++) {
    sum += texture2D(grain, p).r * strength;
    p = rot * p + vec2(.21,.31);
    strength *= .5;
  }
  return sum;
}
float dust(vec2 p) {
  vec2 cell = floor(p);
  vec4 bits = texture2D(grain, (cell+.5)/128.);
  vec2 d = fract(p)-(.23 + bits.rg*.54);
  float strength = .78 + .22*sin(t*1.6+bits.a*29.);
  return strength*smoothstep(.82,1.,bits.b)*(1.-smoothstep(.002,.083,length(d)));
}
float flash(vec2 atPoint, vec2 origin, vec2 size) {
  vec2 d = (atPoint-origin) / size;
  return exp(-dot(d,d));
}
void main(){
  float r2 = dot(at,at);
  if(r2>1.) { gl_FragColor=vec4(0.); return; }
  float z = sqrt(1.-r2);
  vec3 n = vec3(at,z);
  vec3 view = normalize(vec3(tilt*.12,-1.));
  vec3 ray = refract(view,n,.735);
  vec2 p = n.xy+ray.xy*(1.16+.62*z);
  vec2 film = turn(.35+.1*sin(t*.17))*p;
  film.x += .26*sin(p.y*5.+t*.34);
  film.y -= .19*cos(p.x*3.+t*.21);
  vec2 turbulence = vec2(cloud(film*.037+vec2(t*.003,.2)),cloud(p*.032-vec2(.1,t*.004)));
  float mist = cloud(film*.055+turbulence*.077+vec2(-t*.003,.18));
  float vein = 1.-abs(mist-.57)*4.;
  float field = smoothstep(.24,.88,mist);
  float horizon = .5+.5*cos(3.*film.y+t*.24+.5);
  float core = flash(p, vec2(.01,-.02),vec2(.37,.42));
  vec3 c = vec3(.008,.022,.081) + vec3(.01,.064,.186)*z;
  c += tint * (.05+.52*field) * (.23+.9*horizon);
  c += (tint.bgr*.70+vec3(.1,.0,.13))*pow(clamp(vein,0.,1.),4.)*.22;
  c += vec3(1.,.82,.42)*smoothstep(.64,.89,mist)*.69;
  c += (tint*.4+.14)*core*(.32+energy*.41);
  c += vec3(1.,.93,.72)*(dust(turn(t*.025)*p*22.)+.83*dust(p*33.-t*.14));
  vec2 lit = at-tilt*.095;
  vec2 q = turn(-.62)*lit;
  c *= .63+.37*z;
  c += tint*pow(1.-z,2.)*.53;
  c += vec3(.75,.86,1.)*flash(q,vec2(-.1,.78),vec2(.56,.054))*.63;
  c += vec3(.78,.93,1.)*flash(q,vec2(-.04,.7),vec2(.59,.22))*.23;
  c += vec3(.98,.88,.62)*flash(q,vec2(.09,-.84),vec2(.45,.047))*.65;
  c += vec3(.72,.91,1.)*flash(lit,vec2(.58,.47),vec2(.038,.052))*.94;
  c += vec3(.7,.97,1.)*flash(lit,vec2(.65,.4),vec2(.014,.022))*.70;
  float edge = smoothstep(.928,.992,r2);
  c += .76*mix(tint,vec3(1.,.94,.8),.6)*edge;
  gl_FragColor=vec4(c,1.-smoothstep(.988,1.,r2));
}
`;

export function createOrbLight(canvas) {
  let gl;
  try {
    gl = canvas.getContext("webgl", {
      antialias: false, alpha: true, depth: false, stencil: false,
      premultipliedAlpha: false, powerPreference: "low-power", failIfMajorPerformanceCaveat: true,
    });
  } catch {
    return null;
  }
  if (!gl) return null;
  const shaders = [];
  const program = gl.createProgram();
  const noise = gl.createTexture();
  const triangle = gl.createBuffer();

  function dispose() {
    gl.useProgram(null);
    gl.deleteBuffer(triangle);
    gl.deleteTexture(noise);
    shaders.forEach(shader => gl.deleteShader(shader));
    gl.deleteProgram(program);
    if (!gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  if (!program || !noise || !triangle) { dispose(); return null; }
  for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(kind);
    if (!shader) { dispose(); return null; }
    shaders.push(shader);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    dispose();
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "p");
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(position);
  const bytes = new Uint8Array(128 * 128 * 4);
  let seed = 1492;
  for (let i = 0; i < bytes.length; ++i) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    bytes[i] = seed >>> 24;
  }
  gl.bindTexture(gl.TEXTURE_2D, noise);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 128, 128, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const clock = gl.getUniformLocation(program, "t");
  const tint = gl.getUniformLocation(program, "tint");
  const tilt = gl.getUniformLocation(program, "tilt");
  const energy = gl.getUniformLocation(program, "energy");
  return {
    draw({ time, x, y, color, charge }) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(clock, time / 1000);
      gl.uniform3fv(tint, color);
      gl.uniform2f(tilt, x, y);
      gl.uniform1f(energy, charge);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose,
  };
}
