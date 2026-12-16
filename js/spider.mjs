import * as T from './three.min.js';

const vertex=`
#include <common>
#include <skinning_pars_vertex>
attribute float gloss;
varying vec2 tex;
varying float finish;
varying vec3 norm;
void main(){
  tex=uv;
  finish=gloss;
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  norm=normalize(normalMatrix*objectNormal);
  #include <begin_vertex>
  #include <skinning_vertex>
  gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);
}`;

const fragment=`
uniform sampler2D hideMap;
uniform vec2 gaze;
uniform float time, surge, fury, wake;
varying vec2 tex;
varying float finish;
varying vec3 norm;
float spot(vec2 d,float r){
  return 1./(1.+dot(d,d)/(r*r));
}
void main(){
  vec3 skin=texture2D(hideMap,tex).rgb;
  vec3 n=normalize(norm);
  if(n.z<0.)n=-n;
  vec3 halfVector=normalize(vec3(.4*gaze.x-.35,.4-.3*gaze.y,.7));
  float shine=pow(max(0.,dot(n,halfVector)),24.);
  float rim=pow(1.-n.z,3.);
  vec3 metal=vec3(.98,.55,.24)*(skin.r+.05)*shine*(.37+surge*.35);
  vec3 color=skin*min(finish,1.)+metal*min(finish,1.)+vec3(.26,.044,.014)*rim*max(0.,n.y)*finish;
  float underside=1.-smoothstep(.04,.42,finish);
  color+=vec3(.06,.015,.013)*underside;
  if(finish>1.5){
    vec2 p=vec2(tex.x,1.-tex.y)*vec2(1672.,941.);
    bool left=p.x<1234.;
    vec2 a=p-(left?vec2(1172.,493.):vec2(1299.,492.));
    vec2 b=p-(left?vec2(1167.,412.):vec2(1296.,412.));
    vec2 c=p-(left?vec2(1105.,448.):vec2(1365.,447.));
    vec2 d=p-(left?vec2(1115.,495.):vec2(1354.,495.));
    float inner=spot(a,23.)+spot(b,12.);
    float outer=spot(c,14.)+spot(d,9.);
    float glow=inner*smoothstep(.03,.34,wake)+outer*smoothstep(.25,.57,wake);
    float power=.41+.22*sin(time*1.52-.8)+surge*.82+fury*.48;
    float glint=spot(a-gaze*10.,4.8)+spot(b-gaze*6.,2.8)+spot(c-gaze*5.,2.6);
    color+=vec3(.7,.058,.018)*glow*(power+1.15*(1.-wake))+vec3(1.,.72,.35)*glint*power;
  }
  gl_FragColor=vec4(color,1.-underside*smoothstep(.54,.72,1.-tex.y));
}`;

const scale=980/1672;
function point(x,y,z){
  const k=scale*(1-z/1672);
  return new T.Vector3((x-836)*k,(470.5-y)*k,z*scale);
}

export function createSpider(state,texture){
  const bones=[],rest=[];
  function joint(name,parent,x,y,z){
    const bone=new T.Bone();
    bone.name=name;
    const location=point(x,y,z);
    bone.position.copy(location);
    if(parent){
      parent.add(bone);
      bone.position.sub(rest[bones.indexOf(parent)]);
    }
    bones.push(bone);
    rest.push(location);
    return bone;
  }
  const thorax=joint('thorax',null,1233,437,235);
  const abdomen=joint('abdomen',thorax,1231,346,146);
  const head=joint('head',thorax,1233,437,325);
  const indices=[],positions=[],skin=[],weights=[],uv=[],finish=[];
  const sides=36;
  function shell(rows,bone,gloss,project=(x,y)=>[x,y]){
    const first=positions.length/3, index=bones.indexOf(bone);
    for(let i=0;i<rows.length;i++){
      const [y,l,r,z,depth,blend=0]=rows[i];
      for(let j=0;j<sides;j++){
        const angle=j*Math.PI*2/sides;
        const x=(l+r+(r-l)*Math.sin(angle))*.5;
        const [px,py]=project(x,y);
        positions.push(...point(px,py,z+depth*Math.cos(angle)).toArray());
        uv.push(x/1672,1-y/941);
        const shadow=bone===abdomen?T.MathUtils.smoothstep(y,482,576):0;
        finish.push(gloss*(1-.96*shadow));
        skin.push(index,Math.max(0,bones.indexOf(bone.parent)),0,0);
        weights.push(1-blend,blend,0,0);
        if(i){
          const a=first+(i-1)*sides+j,b=first+(i-1)*sides+(j+1)%sides;
          indices.push(a,a+sides,b,b,a+sides,b+sides);
        }
      }
    }
  }

  shell([
    [164,1220,1244,115,9],[173,1179,1286,118,45],[194,1132,1333,119,74],
    [222,1091,1380,128,95],[265,1066,1405,139,112],[318,1008,1462,150,129],
    [368,980,1487,166,135],[440,956,1510,181,125],[516,980,1485,177,106],
    [581,1030,1435,170,60],[608,1065,1406,170,57],[638,1088,1381,170,46],
    [670,1140,1331,163,32],[689,1174,1297,166,19],[714,1224,1254,166,5]
  ],abdomen,.88);
  shell([
    [243,1210,1255,308,7],[262,1146,1320,308,37],[292,1091,1375,306,65],
    [323,1045,1428,300,91],[355,1011,1453,296,106],[396,971,1497,291,127],
    [435,970,1497,291,139],[447,1025,1447,295,151],[475,1060,1412,314,148],
    [514,1075,1397,324,133],[542,1064,1408,311,117],[569,1122,1350,329,100],
    [594,1186,1287,354,72],[634,1233,1239,357,3]
  ],head,2);
  shell([
    [116,1226,1227,330,1],[176,1220,1234,336,13],[219,1210,1249,333,26],
    [266,1199,1267,346,36],[309,1180,1289,361,42],[365,1227,1241,395,18]
  ],head,1);
  const jaws=[],legs=[];
  const front=[
    [419,879,896,348,8],[433,855,925,363,35],[468,825,955,385,68],
    [508,781,910,405,70],[545,759,878,435,81],[579,732,849,473,79],
    [596,716,843,491,82],[624,722,827,500,83],[689,671,808,548,85],
    [784,617,775,604,85],[864,585,746,652,86],[941,531,711,699,94],
    [1085,433,647,764,115]
  ];
  const arch=[
    [3,827,835,218,3],[21,738,818,242,23],[52,668,794,268,42],
    [74,617,748,275,47],[101,581,686,281,55],[142,526,649,289,61],
    [190,492,607,286,64],[245,450,559,263,58],[280,413,553,245,65],
    [316,385,499,217,58],[391,359,464,182,45],[486,330,431,151,43],
    [600,309,384,112,37],[729,300,350,90,25],[819,292,307,58,8]
  ];
  const middle=[
    [259,683,686,165,2],[293,665,696,179,15],[324,618,715,191,40],
    [350,584,702,197,47],[381,562,637,190,40],[446,497,579,175,40],
    [502,475,538,148,34],[594,425,484,114,30],[704,402,430,90,16],[759,386,400,58,4]
  ];
  const links=[
    [[446,880,930,354,18],[471,903,971,339,40],[506,924,1015,302,47],[541,967,1064,281,46],[583,1014,1104,266,25],[606,1086,1105,229,12]],
    [[25,770,812,222,10],[64,773,828,209,29],[130,795,851,186,35],[198,817,865,163,32],[245,841,905,144,36],
      [306,864,912,143,34],[399,894,947,144,40],[458,929,996,150,45],[512,962,1030,159,27]],
    [[274,678,691,153,9],[315,649,721,154,33],[361,684,758,137,38],[399,738,802,126,37],
      [450,805,867,118,43],[502,881,953,123,40],[541,945,1012,126,29],[578,1011,1095,145,37],[606,1100,1150,159,23]]
  ];
  for(const sign of [-1,1]){
    const reflect=x=>sign===1?2467-x:x;
    const jaw=joint('fang'+sign,head,reflect(1128),561,418);
    jaws.push({jaw,sign});
    shell([
      [537,1111,1140,389,12,.7],[553,1098,1159,405,31,.32],[580,1094,1160,427,37],
      [613,1095,1146,452,29],[649,1104,1142,466,23],[688,1118,1150,480,19],
      [729,1143,1164,489,11],[760,1166,1177,496,6],[781,1185,1186,501,1]
    ],jaw,1,(x,y)=>[reflect(x)+(sign===1?y>650?15:9:0),y]);
    shell([
      [565,1184,1189,372,5],[596,1172,1202,383,15],[635,1187,1205,420,12],
      [669,1205,1215,433,7],[692,1221,1222,446,1]
    ],jaw,.86,(x,y)=>[reflect(x),y]);
    shell([
      [212,990,991,322,1],[251,976,984,323,6],[285,980,994,330,11],
      [319,995,1021,337,17],[346,1021,1101,342,23],[362,1085,1118,365,19],
      [391,1115,1137,374,9]
    ],head,1,(x,y)=>[reflect(x),y]);
    for(const [i,profile] of [front,arch,middle,middle].entries()){
      const layer=i===3?2:i;
      const link=links[layer];
      const project=(x,y)=>{
        if(i===3)return [reflect(1233+(x-1233)*.84+T.MathUtils.smoothstep(x,780,1050)*86),y*.84+169-T.MathUtils.smoothstep(x,780,1050)*64];
        if(sign===1 && i===0)return [2467-x+Math.max(0,1-(y-420)/490)*34,y-41];
        if(sign===1 && i===1)return [2425-x,y+39];
        return [reflect(x),y];
      };
      const offset=i===3?-88:0;
      const [ky,kl,kr,kz]=profile[i===0?2:1];
      const kneePoint=project((kl+kr)/2,ky);
      const hipPoint=project([1050,989,990,1010][i],[551,478,519,509][i]);
      const femur=joint('femur'+sign+'.'+i,thorax,...hipPoint,[271,163,140,100][i]);
      const tibia=joint('knee'+sign+'.'+i,femur,...kneePoint,kz+offset);
      const cut=[7,8,5,5][i];
      const [ay,al,ar,az]=profile[cut];
      const tarsus=joint('ankle'+sign+'.'+i,tibia,...project((al+ar)/2,ay),az+offset);
      const foot=profile.at(-1);
      const anchor=joint('foot'+sign+'.'+i,tarsus,...project((foot[1]+foot[2])/2,foot[0]),foot[3]+offset);
      const tint=[1,.94,.66,.42][i];
      const layerDepth=([y,l,r,z,d])=>[y,l,r,z+offset,d];
      shell(link.map(layerDepth),femur,tint,project);
      const start=positions.length/3;
      shell(profile.map(layerDepth),tibia,tint,project);
      for(let j=0;j<profile.length;j++){
        const blend=T.MathUtils.smoothstep(j,cut-1,cut+1);
        for(let v=0;v<sides;v++){
          const base=4*(start+j*sides+v);
          skin[base+1]=bones.indexOf(tarsus);
          weights[base]=1-blend;
          weights[base+1]=blend;
        }
      }
      legs.push({i,sign,femur,tibia,tarsus,anchor,restFoot:rest.at(-1).clone()});
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setIndex(indices);
  const attribute=(name,values,size,Type=T.Float32BufferAttribute)=>geometry.setAttribute(name,new Type(values,size));
  attribute('position',positions,3);
  attribute('uv',uv,2);
  attribute('skinIndex',skin,4,T.Uint16BufferAttribute);
  attribute('skinWeight',weights,4);
  attribute('gloss',finish,1);
  geometry.computeVertexNormals();
  const material=new T.ShaderMaterial({
    vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide,
    transparent:true,forceSinglePass:true,
    uniforms:{...state,hideMap:{value:texture}}
  });
  const mesh=new T.SkinnedMesh(geometry,material);
  mesh.name='Brood';
  mesh.add(thorax);
  mesh.bind(new T.Skeleton(bones));
  mesh.frustumCulled=false;
  const base=thorax.position.clone();
  const toFoot=new T.Vector3(),goal=new T.Vector3(),inverse=new T.Quaternion(),delta=new T.Quaternion();
  function animate(time,gaze,surge,fast){
    const breath=Math.sin(time*1.48)+.17*Math.sin(time*2.96);
    const alert=surge*(fast?1.18:1);
    thorax.position.set(2*gaze.x,5.6*breath+6*alert,8*breath+21*alert).add(base);
    thorax.rotation.set(.013*breath,.026*gaze.x,.013*Math.sin(time*.7));
    abdomen.rotation.x=-.044*breath;
    head.rotation.set(.084*gaze.y+.022*Math.sin(time*1.64)+.09*alert,.108*gaze.x,-.036*gaze.x+.022*Math.cos(.92*time));
    for(const {jaw,sign} of jaws){
      const twitch=Math.pow(Math.max(0,Math.sin(time*2.44+.07*sign)),8);
      jaw.rotation.set(.06*breath+.16*alert,sign*(.08*twitch+.12*alert),sign*(.046+.05*breath+.11*twitch+.21*alert));
    }
    for(const {i,sign,femur,tibia,tarsus,anchor,restFoot} of legs){
      const rhythm=time*(.95+i*.073)+i*1.8+sign*1.3;
      const lift=Math.pow(Math.max(0,Math.cos(rhythm)),6);
      const stride=.048*Math.sin(rhythm)+.095*lift+alert*.12;
      femur.rotation.set(.09*lift+.043*breath,sign*(.032*Math.sin(rhythm)+.05*alert),-sign*stride);
      tibia.rotation.set(.05*Math.cos(rhythm),-.05*sign*lift,sign*(stride*1.54-.023*breath));
      tarsus.quaternion.identity();
      tarsus.updateWorldMatrix(true,false);
      tarsus.getWorldPosition(goal).sub(restFoot).negate().normalize();
      tarsus.getWorldQuaternion(inverse).invert();
      goal.applyQuaternion(inverse);
      toFoot.copy(anchor.position).normalize();
      tarsus.quaternion.slerp(delta.setFromUnitVectors(toFoot,goal),.94);
    }
  }
  return {mesh,animate};
}
