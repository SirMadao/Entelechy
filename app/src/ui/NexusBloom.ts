// A single transparent GPU pass for the plasma, edge bloom and diffraction.
// The wireframe remains visible when WebGL is unavailable or loses its context.
export function bloom(canvas: HTMLCanvasElement | OffscreenCanvas) {
  const gl=canvas.getContext("webgl",{antialias:false,depth:false,premultipliedAlpha:false}) as WebGLRenderingContext | null;
  if(!gl)return;
  const program=gl.createProgram();
  if(!program)return;
  function attach(kind:number,source:string){
    const shader=gl!.createShader(kind);
    if(!shader)return;
    gl!.shaderSource(shader,source);
    gl!.compileShader(shader);
    gl!.attachShader(program!,shader);
    gl!.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER,`
    attribute vec2 point;
    varying vec2 uv;
    void main(){uv=point;gl_Position=vec4(point,0.,1.);}
  `);
  attach(gl.FRAGMENT_SHADER,`
    precision mediump float;
    varying vec2 uv;
    uniform vec3 state;
    void main(){
      float t=state.x;
      float pulse=state.y;
      float age=state.z;
      vec2 p=uv/(1.+pulse*.12);
      float r=length(p);
      float a=atan(p.y,p.x);
      float z=sqrt(max(0.,1.-r*r*5.76));
      float wave=sin(a*7.+t*9.+z*8.)*.012+sin(13.*a-t*6.)*.005;
      float rim=abs(r-.414);
      float edge=.55*exp(-rim*100.)+.22*exp(-rim*18.);
      float plasma=exp(-abs(r-.29-wave)*85.)*(.23+.17*sin(3.*a+6.*t));
      float flash=exp(-abs(r-age*1.22)*45.)*max(0.,1.-age);
      float light=exp(-abs(p.y)*190.)*(1.-r)*(.6+pulse)+
        .27*exp(-abs(p.y+.034*p.x)*82.)*exp(-r*2.);
      float power=exp(-r*6.)*(.8+pulse)+plasma+edge+flash+light;
      vec3 colour=mix(vec3(.02,.48,1.),vec3(.56,1.,1.),min(1.,power));
      gl_FragColor=vec4(colour,clamp(power,0.,1.));
    }
  `);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return;}
  gl.useProgram(program);
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const point=gl.getAttribLocation(program,"point");
  gl.enableVertexAttribArray(point);
  gl.vertexAttribPointer(point,2,gl.FLOAT,false,0,0);
  const state=gl.getUniformLocation(program,"state");
  return {
    paint(t:number,pulse:number,age:number){
      gl.uniform3f(state,t,pulse,Math.min(age,1));
      gl.drawArrays(gl.TRIANGLES,0,3);
    },
    dispose(){gl.deleteBuffer(buffer);gl.deleteProgram(program);}
  };
}
