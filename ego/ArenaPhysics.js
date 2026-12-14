export const ARENA = Object.freeze({height:12, restitution:.8, friction:0, gravity:12, mass:.43});
export function buildArena(R,world,field,types){
  const {x:edgeX,z:edgeZ,goal,bar}=field,post=.075,combine=R.CoefficientCombineRule.Max;
  function fixed(desc,type,x,y,z,friction,restitution){
    const c=world.createCollider(desc.setTranslation(x,y,z).setFriction(friction)
      .setRestitution(restitution).setRestitutionCombineRule(combine));
    if(type==='board')c.setFrictionCombineRule(R.CoefficientCombineRule.Min);
    types.set(c.handle,type);
  }
  function board(x,y,z,hx,hy,hz){
    fixed(R.ColliderDesc.cuboid(hx,hy,hz),'board',x,y,z,ARENA.friction,ARENA.restitution);
  }
  fixed(R.ColliderDesc.cuboid(edgeX+7,.24,edgeZ+7),'ground',0,-.24,0,.37,.45);
  // Walls are closed above each goal and interrupted only by the actual mouth.
  board(0,ARENA.height+.18,0,edgeX+1,.18,edgeZ+1);
  const tall=ARENA.height,thickness=.18,top=bar+.04;
  for(const s of [-1,1]){
    board(s*(edgeX+thickness),tall/2,0,thickness,tall/2,edgeZ+1);
    const sideWidth=(edgeX+.025-goal)*.5;
    for(const xSign of [-1,1]){
      board(xSign*(goal+sideWidth),tall/2,s*(edgeZ+thickness),sideWidth,tall/2,thickness);
      fixed(R.ColliderDesc.cylinder(bar*.5,post),'woodwork',xSign*goal,bar*.5,s*edgeZ,.13,.77);
    }
    board(0,(tall+top)*.5,s*(edgeZ+thickness),goal,(tall-top)*.5,thickness);
    // Crossbar is a cylinder along X; its length joins the upright cylinders.
    const rot={x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2};
    fixed(R.ColliderDesc.cylinder(goal,post).setRotation(rot),'woodwork',0,bar,s*edgeZ,.13,.77);
    // Containment behind the line is also geometric; gameplay resets after a goal.
    board(0,bar*.54,s*(edgeZ+2.35),goal,bar*.54,.12);
    for(const xSign of [-1,1])board(xSign*(goal+.1),bar*.54,s*(edgeZ+1.23),.10,bar*.54,1.23);
  }

}
