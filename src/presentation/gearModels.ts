import * as THREE from 'three';
import { block, oval, rod,part,batchRigid } from './modelParts.ts';
import { itemPigment as pigment } from './itemFinishes.ts';
import { styleCharacter } from './celShading.ts';
import { isShield, itemSpecs, shields, type ShieldId, type HeadId } from '../raid/catalog.ts';

function silhouette(parent:THREE.Group,material:THREE.MeshStandardMaterial,points:readonly [number,number][],thickness:number,z:number,bevel=.006){
  const shape=new THREE.Shape();points.forEach(([x,y],i)=>i?shape.lineTo(x,y):shape.moveTo(x,y));shape.closePath();
  const geometry=new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:6});geometry.translate(0,0,-thickness/2);return part(parent,geometry,material,[0,0,z]);
}

// One shared asset for the equipment portrait, recharge prop and inventory thumbnail.
export function makeGearModel(item:ShieldId|HeadId|'shield-cell') {
  const root=new THREE.Group(),ink=pigment(0x263c50,'fabric'),steel=pigment(0x97b5bc,'metal'),white=pigment(0xe3ece2,'paint'),rubber=pigment(0x263941,'rubber'),trim=pigment(0x536a71,'fabric');
  if(isShield(item)){
    const color=new THREE.Color(itemSpecs[item].color),shell=pigment(color.getHex(),'panel'),glow=pigment(color.getHex(),'paint',.45),piping=pigment(color.clone().multiplyScalar(.66),'paint');
    silhouette(root,ink,[[-.142,-.177],[.142,-.177],[.177,-.115],[.177,.065],[.133,.168],[.095,.174],[.067,.128],[-.067,.128],[-.095,.174],[-.133,.168],[-.177,.065],[-.177,-.115]],.072,0,.009);
    silhouette(root,rubber,[[-.123,-.157],[.123,-.157],[.153,-.107],[.153,.086],[.095,.139],[-.095,.139],[-.153,.086],[-.153,-.107]],.018,-.039,.004);
    const tier = shields[item] / 25;
    for(const s of [-1,1]){
      block(root,ink,[.055,.28,.078],[s*.14,.18,-.014],.022).rotation.z=s*.14;
      block(root,trim,[.055,.122,.045],[s*.142,.205,.029],.017).rotation.z=s*.14;
      for(const y of [.166,.212,.253])block(root,steel,[.043,.006,.009],[s*(.141+(y-.212)*.14),y,.054],.002).rotation.z=s*.14;
      block(root,rubber,[.079,.041,.066],[s*.173,-.073,-.004],.012);
      block(root,piping,[.052,.016,.021],[s*.174,-.072,.039],.004);
      for(let k=0;k<6;k++)block(root,trim,[.006,.017,.005],[s*.168,-.131+k*.042,.040],.001);
      if(tier===1){
        block(root,steel,[.065,.12,.022],[s*.141,.073,.057],.012);
        block(root,ink,[.102,.096,.060],[s*.107,-.110,.043],.015);
      }else if(tier===2){
        block(root,shell,[.155,.17,.060],[s*.094,.076,.042],.027).rotation.z=s*.11;
        block(root,steel,[.125,.032,.012],[s*.095,.026,.079],.009);
        block(root,ink,[.082,.105,.070],[s*.135,-.104,.041],.017);
        block(root,shell,[.066,.08,.016],[s*.135,-.104,.083],.013);
      }else if(tier===3){
        for(let j=0;j<3;j++){
          block(root,j===1?steel:shell,[.150,.045,.086],[s*(.102+j*.021),.119-j*.066,.040],.012).rotation.z=-s*.28;
        }
        block(root,glow,[.038,.094,.025],[s*.155,-.105,.066],.010);
      }else if(tier===4){
        block(root,shell,[.130,.094,.105],[s*.204,.186,.033],.024).rotation.z=-s*.24;
        block(root,shell,[.173,.151,.070],[s*.105,.052,.058],.020).rotation.z=s*.17;
        block(root,steel,[.103,.071,.087],[s*.153,-.085,.043],.012).rotation.z=-s*.14;
        block(root,glow,[.066,.013,.012],[s*.181,.186,.089],.004).rotation.z=-s*.24;
      }else{
        block(root,shell,[.125,.287,.097],[s*.103,.004,.058],.035).rotation.z=-s*.18;
        block(root,steel,[.064,.098,.089],[s*.170,.128,.036],.015).rotation.z=-s*.28;
        block(root,glow,[.022,.129,.013],[s*.104,.014,.110],.006).rotation.z=-s*.18;
      }
    }
    const centerWidth=tier===1?.191:tier===5?.145:.111;
    block(root,tier===1?shell:steel,[centerWidth,tier===1?.242:.205,.067],[0,-.025,.049],.025);
    if(tier===1){
      block(root,ink,[.084,.056,.018],[0,.018,.083],.008);
      block(root,glow,[.050,.015,.008],[0,.019,.095],.005);
    }else{
      const ring=new THREE.Mesh(new THREE.TorusGeometry(tier===5?.046:.035,.009,8,tier===5?20:12),glow);
      ring.position.set(0,.020,.098);root.add(ring);
      oval(root,ink,[.025,.025,.011],[0,.020,.100]);oval(root,glow,[.014,.014,.008],[0,.020,.112]);
    }
    for(let j=0;j<shields[item]/25;j++)block(root,glow,[.015,.031,.009],[(j-(shields[item]/25-1)/2)*.018,-.095,.089],.003);
    // Small edge fittings, painted badges and meter marks distinguish tier silhouettes.
    for(const s of [-1,1]){
      block(root,steel,[.027,.015,.023],[s*.087,-.143,.052],.004);
      block(root,piping,[.024,.008,.009],[s*.067,-.140,.073],.002);
      if(tier>=3)block(root,glow,[.042,.009,.011],[s*.09,.124,.089],.003).rotation.z=s*.24;
    }
    silhouette(root,trim,[[-.078,-.16],[.078,-.16],[.089,-.146],[-.089,-.146]],.014,.038,.003);
  }else if(item==='head-scout'||item==='head-survey'){
    const mine=item==='head-survey',shell=pigment(mine?0xeabc54:0xe3a650,'paint'),band=pigment(0x41596a,'rubber'),lightStripe=pigment(0xe8e7ce,'paint');
    const dome=new THREE.Mesh(new THREE.SphereGeometry(1,32,16,0,Math.PI*2,0,Math.PI*.51),shell);dome.scale.set(.159,.14,.161);root.add(dome);
    // Solid annular brim and dark inner rim, so the underside reads as a shell.
    const brimShape=new THREE.Shape();brimShape.absellipse(0,.024,.174,.187,0,Math.PI*2,false);const hole=new THREE.Path();hole.absellipse(0,0,.141,.145,0,Math.PI*2,true);brimShape.holes.push(hole);
    const brim=new THREE.ExtrudeGeometry(brimShape,{depth:.011,bevelEnabled:true,bevelThickness:.003,bevelSize:.003,bevelSegments:2,curveSegments:20});brim.rotateX(Math.PI/2);part(root,brim,shell,[0,.006,0]);
    const lining=band.clone();lining.side=THREE.DoubleSide;const liner=new THREE.Mesh(new THREE.SphereGeometry(1,28,12,0,Math.PI*2,0,Math.PI*.50),lining);liner.scale.set(.144,.127,.146);root.add(liner);
    block(root,shell,[.045,.024,.27],[0,.108,-.013],.018);
    for(const s of [-1,1]){
      block(root,band,[.035,.025,.063],[s*.149,.018,-.021],.007);
      block(root,steel,[.025,.013,.038],[s*.162,.021,-.021],.004);
      block(root,lightStripe,[.018,.027,.085],[s*.154,.046,.043],.008);
      block(root,band,[.023,.04,.048],[s*.123,-.006,-.048],.008);
    }
    if(mine){
      block(root,band,[.20,.044,.033],[0,.045,.139],.012);
      const glint=pigment(0xffedb5,'paint',.7);rod(root,ink,[0,.058,.151],[0,.058,.202],.045,.038,20);rod(root,steel,[0,.058,.198],[0,.058,.21],.037,.032,20);rod(root,glint,[0,.058,.211],[0,.058,.215],.026,.029,20);
      for(const x of [-.045,.045])block(root,steel,[.014,.019,.014],[x,.055,.167],.003);
    }
  }else{
    const cyan=pigment(0x6de5cf,'paint',.42);block(root,rubber,[.065,.125,.057],[0,0,0],.013);block(root,steel,[.061,.089,.052],[0,0,0],.009);
    block(root,cyan,[.04,.067,.009],[0,0,.031],.006);for(const y of [-.05,.05])block(root,white,[.063,.017,.055],[0,y,0],.004);block(root,ink,[.027,.016,.036],[0,.071,0],.004);
    for(let i=0;i<3;i++)block(root,white,[.025,.006,.005],[0,-.019+i*.017,.038],.002);
    for(const s of [-1,1])for(const y of [-.036,0,.036])block(root,rubber,[.007,.009,.045],[s*.031,y,0],.002);
  }
  batchRigid(root);styleCharacter(root);return root;
}
