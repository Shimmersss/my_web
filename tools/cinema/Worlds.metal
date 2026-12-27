#include <metal_stdlib>
using namespace metal;

// Ray-cast landscapes, rendered in linear light. Coordinates are in world space.
constant float PI = 3.14159265;
float hash(float2 v) {
    float3 p = fract(v.xyx * float3(.1031,.1030,.0973));
    p += dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
}
float noise(float2 p) {
    float2 f=fract(p), i=floor(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+float2(1,0)),f.x),mix(hash(i+float2(0,1)),hash(i+1.),f.x),f.y);
}
float2 rot(float2 p, float a) { float c=cos(a),s=sin(a); return float2(c*p.x-s*p.y,s*p.x+c*p.y); }
float fbm(float2 p, int n=5) {
    float a=.515, v=0.;
    for(int i=0;i<n;++i) { v+=noise(p)*a; p=float2(p.x*1.58-p.y*1.24,p.x*1.24+p.y*1.58)+9.235; a*=.5; }
    return v;
}
float3 starfield(float2 uv, float t) {
    float3 c=0.;
    for (int i=0;i<3;i++){
        float2 p=uv*(i==0? 120. : i==1 ? 230. : 42.)+10.*i;
        float2 j=floor(p);
        float l=hash(j);
        if (l<.932) continue;
        float2 off=fract(p)-.8*float2(hash(j+13.),hash(j+2.))-.1;
        float r=length(off);
        float v=(.65+.35*sin(t*.9+l*587.))*pow((l-.932)/.068,4.)*(i==2?.65:.28);
        float edge=i==2?.036:(i==0?.078:.105);
        float sparkle=exp(-r*r/(edge*edge))+.035*exp(-r/(edge*3.));
        c+=mix(float3(.36,.68,1.),float3(1.,.78,.5),hash(j+52.))*sparkle*v;
    }
    return c;
}
float3 camera(float2 uv,float3 dir,float roll,float focal) {
    float3 right=normalize(cross(float3(0,1,0),dir));
    float3 up=cross(dir,right);
    float2 lens=rot(uv,roll);
    return normalize(dir*focal+right*lens.x+up*lens.y);
}
float3 atmos(float3 rd,float3 sun,float t,bool direct) {
    float h=max(rd.y,0.);
    float light=clamp(dot(rd,sun),0.,1.);
    float d=length(rd-sun);
    float sunlit=smoothstep(-.105,.15,sun.y);
    float3 haze=mix(float3(.18,.28,.48),float3(1.25,.475,.184),pow(light,7.));
    float3 col=mix(float3(.006,.014,.055),float3(.022,.12,.23),exp(-3.*h));
    col=mix(col,haze,exp(-8.*h)*(.5+sunlit*.45));
    col+=float3(1.,.37,.094)*exp(-d*8.)*1.35;
    if(direct){
        float2 uv = rd.xy/max(rd.z,.01);
        col+=starfield(uv,t)*smoothstep(.14,.5,h)*.52;
        // Wind advects the high cloud bank independently of camera motion.
        float2 pl=rd.xz/(.035+h)*.89;
        float cloud=fbm(float2(.72,1.3)*pl-float2(t*.01,0.),7);
        float lines=fbm(float2(2.1,4.)*pl+t*.017,5);
        float cov=smoothstep(.44,.82,cloud+.17*lines)*smoothstep(.013,.13,h);
        float3 cloudCol=mix(float3(.032,.052,.12),float3(1.,.46,.19),pow(light,5.)*exp(-h*1.8));
        col=mix(col,cloudCol*(.55+lines*.8)+float3(.61,.18,.04)*pow(light,16.),cov*.84);
        col+=float3(1.,.64,.29)*(1.-smoothstep(.033,.034,d))*8.;
    }
    return col;
}
// Dispersive gravity waves, analytic gradient and distance-dependent low pass.
float3 surface(float2 xz,float t,float dist,int layers) {
    float3 v=0.;
    float k=.79, a=.116;
    float2 dir=float2(.588,.809);
    for (int k0=0;k0<layers;++k0){
        dir=rot(dir,2.39996);
        float2 axis=float2(dir.x,.59+dir.y*.88);
        float phase=dot(xz,axis)*k+t*sqrt(9.81*k)+5.94*k0;
        float cs=cos(phase), sn=sin(phase);
        float amp=a/(1.+dist*dist*k*k*.00000025);
        v+=amp*float3(sn+.17*sn*sn,axis*k*cs*(1.+.34*sn));
        xz-=axis*cs*amp*.62;
        k*=1.64; a*=.563;
    }
    return v;
}
float3 ocean(float2 uv,float t) {
    float f=t/18.;
    float3 eye=float3(sin(t*.28)*.7,1.02+pow(f,2.)*4.+.16*sin(t*.68),t*1.85);
    float3 sun=normalize(float3(.245,.018+.155*f,1.));
    float3 rd=camera(uv,normalize(float3(-.066+.098*sin(f*2.7),-.166+.191*sin(f*2.74),1.)),.023*cos(t*.42),.92+.1*f);
    float3 sky=atmos(rd,sun,t,true);
    float a=atan2(rd.x,rd.z);
    for(int i=0;i<3;++i) {
        float n=fbm(float2(a*6.+i*41.,1.+i*52.),8);
        float far=smoothstep(.04,.78,abs(a-.23+.033*i));
        float h=(.045+.22*n*n)*far*(1.-.22*i)+(.014*n);
        if(rd.y<h) {
            float3 stone=mix(float3(.041,.061,.1),float3(.005,.014,.03),.365*i);
            stone+=.17*exp(-7.*abs(a-.23))*float3(1.,.41,.2);
            sky=mix(sky,stone*(.65+.44*exp(-max(0.,rd.y)*17.)),smoothstep(-.001,.001,h-rd.y)*(.68+.11*i));
        }
    }
    if(rd.y<0.){
        float dist=-eye.y/rd.y;
        for(int i=0;i<7;i++){
            float3 q=surface(eye.xz+rd.xz*dist,t,dist,8);
            float loss=eye.y+dist*rd.y-q.x;
            dist+=loss/max(.12,-rd.y+dot(rd.xz,q.yz));
        }
        float3 pos=eye+rd*dist;
        float3 w=surface(pos.xz,t,dist,16);
        float3 normal=normalize(float3(-w.y,1.,-w.z));
        float3 ray=reflect(rd,normal);
        ray.y=abs(ray.y);
        float3 env=atmos(ray,sun,t,false);
        float d=length(ray-sun);
        float fresnel=.04+.96*pow(1.-clamp(dot(-rd,normal),0.,1.),4.);
        float3 spec=float3(1.,.55,.24)*(.064/(.001+d*d))*exp(-d*8.);
        float shaft=exp(-abs(a-.23)*11.);
        float3 water=mix(float3(.001,.014,.03),float3(.003,.123,.15),smoothstep(-.18,.38,w.x));
        water+=float3(.013,.09,.13)*pow(max(0.,dot(normal,-sun)),2.);
        float3 body=mix(water,env,fresnel*.83)+spec*(.28+.72*fresnel);
        body+=float3(.13,.042,.009)*shaft*max(.0,.41+w.x);
        sky=mix(sky,body,exp(-dist*.0026)*smoothstep(0.,.006,-rd.y));
    }
    float g=length(rd-sun);
    sky+=float3(1.,.43,.15)*(.009/(g+.012)+.115*exp(-abs(rd.y-sun.y)*130.)*exp(-g*3.));
    return sky;
}
float sphereHit(float3 delta,float3 dir,float radius) {
    float b=dot(dir,delta), det=b*b-dot(delta,delta)+radius*radius;
    return det>0. ? b-sqrt(det) : -1.;
}
float3 orbit(float2 uv,float t){
    float a=t/24.;
    float3 ro=float3(-2.05+3.1*a, .36+.96*a, -4.92+1.15*sin(a*2.35));
    float3 target=float3(-1.22+1.12*a,-.049+.22*a,.15);
    float3 rd=camera(uv,normalize(target-ro),-.21+.39*a, .94+.18*a);
    float3 sun=normalize(float3(.38,.295,.89));
    float2 sp=rd.xy/max(.12,rd.z);
    float2 m=rot(sp+float2(.33,.14),-.34);
    float fog=fbm(m*4.0,6);
    float mist=fbm(m*8.+fog*5.,6);
    float mist2=fbm(m*15.+mist*2.,5);
    float3 col=float3(.002,.003,.012)+starfield(sp,0.)*1.9;
    col+=(.22+.8*mist2)*mix(float3(.016,.12,.23),float3(.3,.066,.022),fog)*exp(-abs(m.y+.45*fog-.4)*5.)*smoothstep(.2,.84,mist);
    float sd=length(sun-rd);
    col+=float3(1.,.58,.24)*(.13*exp(-sd*4.)+.003/(sd*sd+.0015)+6.*(1.-smoothstep(.014,.016,sd)));
    float3 north=normalize(float3(.33,.94,.08));
    float ringT=-dot(north,ro)/dot(north,rd);
    float3 rp=ro+rd*ringT;
    float radius=length(rp);
    float hit=sphereHit(-ro,rd,1.);
    float closest=length(cross(rd,ro));
    if(hit>0.){
        float3 n=normalize(ro+rd*hit);
        float lat=dot(n,north);
        float lon=atan2(n.z,n.x)+.018*t;
        float cloud=fbm(float2(7.*lon,28.*lat),6);
        float zones=lat+cloud*.018+.011*sin(lon*6.+lat*18.);
        float streak=fbm(float2(2.*lon,zones*72.),5);
        float bands=sin(zones*33.+streak*4.);
        float3 gas=mix(float3(.038,.124,.23),float3(.48,.61,.58),smoothstep(.03,.95,streak+.12*bands));
        gas=mix(gas,float3(1.,.5,.236),smoothstep(.22,.68,fbm(float2(zones*16.,.17),4)-.14*bands)*.81);
        float diffuse=dot(n,sun);
        float3 ringPoint=n-sun*(lat/dot(north,sun));
        float shadow=lat<0. && length(ringPoint)>1.21 && length(ringPoint)<2.14 ? .46:1.;
        float limb=1.-saturate(dot(n,-rd));
        col=gas*(float3(.018,.034,.071)+float3(1.58,1.06,.72)*shadow*pow(max(diffuse,0.),.72));
        col+=pow(limb,3.)*(float3(.13,.45,.77)+float3(1.,.44,.04)*max(0.,diffuse))*smoothstep(-.6,.54,diffuse);
    }else{
        col+=float3(.56,.64,.86)*exp(-abs(closest-1.)*50.)*exp(-sd*2.);
    }
    if (ringT>.0 && (hit<0.||hit>ringT) && radius>1.23 && radius<2.36){
        float grain=noise(float2(radius*303.,13.));
        float bands=fbm(float2(radius*10.,.4),6);
        float alpha=smoothstep(1.23,1.3,radius)*(1.-smoothstep(2.12,2.36,radius));
        alpha*=.5*grain+.74*bands;
        alpha*=.13+.87*smoothstep(.019,.026,abs(radius-1.877));
        alpha*=.32+.68*smoothstep(.002,.01,abs(radius-1.546));
        float side=sphereHit(-rp,sun,1.);
        float3 dust=mix(float3(.2,.175,.16),float3(1.48,.93,.6),.35*grain+.66*bands);
        dust*=side>0.?.065:1.;
        dust+=float3(.17,.31,.49)*exp(-abs(radius-1.3)*10.);
        col=mix(col,dust,saturate(alpha));
    }
    // Foreground natural satellite with its own orbit, lighting and occlusion.
    float3 moon=float3(-1.95*cos(t*.065),-.16+.33*sin(t*.121),-1.71-1.33*sin(.065*t));
    float sat=sphereHit(moon-ro,rd,.177);
    if(sat>.0 && (hit<0.||sat<hit) && (ringT<0.||sat<ringT||radius>2.36)){
        float3 n=normalize(ro+sat*rd-moon);
        float terrain=fbm(n.xy*13.+n.z*6.,6);
        col=float3(.47,.42,.37)*(.4+terrain)*(.014+1.3*pow(saturate(dot(n,sun)),.83));
        col+=float3(.02,.04,.07)*pow(1.-abs(dot(n,rd)),2.);
    }
    col+=float3(.34,.12,.05)*exp(-abs(rd.y-sun.y)*230.)*exp(-sd*3.);
    return col;
}
kernel void expose(device uchar4 *pixels [[buffer(0)]],constant float4 &params [[buffer(1)]],uint2 gid [[thread_position_in_grid]]) {
    float2 size=params.zw;
    float3 rgb=0.;
    for(int i=0;i<4;i++) {
        float2 shift=(float2(i%2,i/2)-.5)*.5;
        float2 uv=((float2(gid)+.5+shift)-.5*size)/size.y*float2(1,-1);
        float t=params.y+(float(i)-1.5)*.0045;
        float3 scene=params.x<.5 ? ocean(uv,t) : orbit(uv,t);
        rgb+=max(scene,0.)*(1.-.39*dot(uv,uv))*.25;
    }
    // Filmic shoulder, sRGB display and gentle fixed dither to avoid banding.
    rgb*=1.13;
    rgb=rgb*(2.51*rgb+.03)/(rgb*(2.43*rgb+.59)+.14);
    rgb=pow(saturate(rgb),float3(1./2.2))+.004*(hash(float2(gid))-.5);
    pixels[gid.x+gid.y*uint(size.x)]=uchar4(uchar3(saturate(rgb)*255.+.5),255);
}
