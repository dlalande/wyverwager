import { elderwyrmRightBounds } from "./elderwyrm-art.js";

type Point = [number, number];
type Band = { left?: number; right?: number; bottom: number; feather: number };
export type ElderwyrmMotionKind = "head" | "tail" | "cast";
export const ELDERWYRM_DURATION = { head: 2760, tail: 1500, cast: 730 };
const ART_WIDTH = 1536;
const ART_HEIGHT = 1024;
const padding: Point = [72, 72];
const rawScale = .5;

// The approved tail follows the top of the coil before turning up and right.
const tailEdges: [Point, Point][] = [
  [[598,549],[610,604]], [[510,545],[513,607]], [[421,545],[425,603]],
  [[394,527],[289,609]], [[391,486],[268,549]], [[424,462],[296,477]],
  [[472,453],[363,433]], [[522,453],[468,402]], [[567,457],[538,415]],
  [[598,470],[590,441]], [[618,484],[615,473]],
];
const verticalAngles = [-3.12,-3.07,-2.79,-2.2,-1.8,-1.61,-1.55,-1.51,-1.48,-1.46];
const tailProjection = .04873086690402016 / .03193879567459374;
const tailCenters = tailEdges.map<Point>(([[ax,ay],[bx,by]])=>[(ax+bx)/2,(ay+by)/2]);
const tailSegments = tailCenters.slice(1).map(([x,y],index)=>{
  const [lastX,lastY]=tailCenters[index];
  const dx=x-lastX, dy=(y-lastY)*tailProjection;
  const angle=Math.atan2(dy,dx);
  const turn=Math.atan2(Math.sin(verticalAngles[index]-angle),Math.cos(verticalAngles[index]-angle));
  return {angle,turn,length:Math.hypot(dx,dy)};
});

const clamp = (t: number) => Math.min(Math.max(t, 0), 1);
const smooth = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };
const headLeft = 765;
const neckJoin = 585;
const launch = {x: 165, y: 18};
const jawHinge = [1250,209];
const lip: Point[] = [[1249,197],[1310,203],[1372,215],[1431,227],[1471,232],[1491,229]];
const jawCut: Point[] = [...lip,[1503,283],[1430,288],[1320,289],[1225,274],[1234,232]];

function jawAngle(elapsed: number) {
  return .28*smooth((elapsed-105)/100)*(1-smooth((elapsed-320)/300));
}

function jawPoint([x, y]: Point, angle: number): Point {
  const [hx,hy]=jawHinge;
  const dx=x-hx, dy=y-hy;
  return [hx+dx*Math.cos(angle)-dy*Math.sin(angle),hy+dx*Math.sin(angle)+dy*Math.cos(angle)];
}

export function elderwyrmCastReach(elapsed: number) {
  const drawBack=-.24*smooth(elapsed/110)*(1-smooth((elapsed-110)/100));
  return drawBack+smooth((elapsed-110)/100)*(1-smooth((elapsed-320)/410));
}

const width=425, depth=.8/.93, left=(.93-.8)*width/2+89, k=(depth-1)/width;
const factor=248/width*depth, step=width/14;
const [sx,sy]=[.03193879567459374,.04873086690402016];
const [ox,oy]=[298.6627642865472,78.21703101462863];
function sourceAt(x: number, y: number){
  const gx=(x+10)*step, gy=(y+7)*step, w=1+k*gy;
  return [((.8*gx-left/width*gy+left)/w-ox)/sx, (factor*gy/w-oy)/sy];
}

export function elderwyrmGroundAt(x: number, y: number) {
  const screenX=x*sx+ox, screenY=y*sy+oy;
  const gy=screenY/(factor-k*screenY);
  const gx=(screenX*(1+k*gy)+left/width*gy-left)/.8;
  return {column:gx/step-10,row:gy/step-7};
}

const woundedNeckShift = (y: number) => smooth((750 - y) / 82);

export function elderwyrmReleasePoint(injured: boolean) {
  const lower = jawPoint([1485, 230], jawAngle(220));
  return elderwyrmGroundAt((1485 + lower[0]) / 2 + launch.x, (230 + lower[1]) / 2 + launch.y + (injured ? 382 : 0));
}

export function elderwyrmNeckDripPoint(reach: number) {
  const x = 1106, y = 704;
  const bend = woundedNeckShift(y) * reach;
  return elderwyrmGroundAt(x + launch.x * bend, y + launch.y * bend);
}

export function createElderwyrmRig() {
  const raw = document.createElement("canvas");
  raw.width = 910;
  raw.height = 562;
  const context = raw.getContext("2d");
  if (!context) return;
  const paint = context;

  function drawTriangle(sourceTriangle: [Point, Point, Point], targetTriangle: [Point, Point, Point], source: HTMLImageElement) {
    const [[x0,y0],[x1,y1],[x2,y2]] = sourceTriangle;
    const [[u0,v0],[u1,v1],[u2,v2]] = targetTriangle;
    const dx1=x1-x0, dy1=y1-y0, dx2=x2-x0, dy2=y2-y0;
    const det=dx1*dy2-dx2*dy1;
    if (Math.abs(det)<1) return;
    const a=((u1-u0)*dy2-(u2-u0)*dy1)/det;
    const b=((v1-v0)*dy2-(v2-v0)*dy1)/det;
    const c=(dx1*(u2-u0)-dx2*(u1-u0))/det;
    const d=(dx1*(v2-v0)-dx2*(v1-v0))/det;
    const cx=(u0+u1+u2)/3, cy=(v0+v1+v2)/3;
    paint.save();
    paint.beginPath();
    // Expand the triangle slightly so antialiasing leaves no seams.
    targetTriangle.forEach(([x,y], i) => {
      const length=Math.hypot(x-cx,y-cy) || 1;
      paint[i ? 'lineTo' : 'moveTo'](x+2*(x-cx)/length,y+2*(y-cy)/length);
    });
    paint.closePath();
    paint.clip();
    paint.transform(a,b,c,d,u0-a*x0-c*y0,v0-b*x0-d*y0);
    paint.drawImage(source, 0, 0, ART_WIDTH, ART_HEIGHT);
    paint.restore();
  }

  function cutTail() {
    paint.save();
    paint.globalCompositeOperation = 'destination-out';
    paint.beginPath();
    const border: Point[] = [[250,385],[640,385],[640,549],[598,549],[600,600],[516,602],[440,600],[360,600],[305,601],[250,608]];
    paint.moveTo(...border[0]);
    for (const [x,y] of border.slice(1)) {
      paint.lineTo(x,y);
    }
    paint.closePath();
    paint.fill();
    paint.restore();
  }

  function liftTail(lift: number, shake: number, phase: number): [Point, Point][] {
    const centers: Point[] = [tailCenters[0]];
    const rotations = tailSegments.map(({turn},i)=>{
      const tipWeight = Math.max(0,(i-3)/(tailSegments.length-4));
      return lift*turn + Math.sin(phase-i*.64)*.25*tipWeight**2*shake;
    });
    for (const [i,{angle,length}] of tailSegments.entries()) {
      const [x,y] = centers[i];
      const direction = angle + rotations[i];
      centers.push([x+Math.cos(direction)*length,y+Math.sin(direction)*length/tailProjection]);
    }
    return tailEdges.map((section,i)=>{
      if (!i) return section;
      const [x,y]=tailCenters[i], [tx,ty]=centers[i];
      const rotation=(rotations[i-1]+(rotations[i] ?? rotations[i-1]))/2;
      const cos=Math.cos(rotation), sin=Math.sin(rotation);
      const rotate = ([px, py]: Point): Point => {
        const dx=px-x, dy=(py-y)*tailProjection;
        return [tx+dx*cos-dy*sin,ty+(dx*sin+dy*cos)/tailProjection];
      };
      return [rotate(section[0]), rotate(section[1])];
    });
  }

  function drawTail(t: number, source: HTMLImageElement) {
    const lift=smooth(t/.30)*smooth((1-t)/.32);
    const shake=smooth((t-.28)/.12)*smooth((.77-t)/.12);
    if (lift < .015) return false;
    const moved = liftTail(lift, shake, t * 2 * Math.PI * 9);
    cutTail();
    paint.globalCompositeOperation = 'destination-over';
    for (let i=1;i<tailEdges.length;i++) {
      const [a,b]=tailEdges[i-1], [c,d]=tailEdges[i];
      const [e,f]=moved[i-1], [g,h]=moved[i];
      drawTriangle([a,b,c],[e,f,g],source);
      drawTriangle([b,c,d],[f,g,h],source);
    }
    paint.globalCompositeOperation = 'source-over';
    return true;
  }

  function tracePolygon(points: Point[]) {
    paint.beginPath();
    points.forEach(([x,y],i)=>paint[i ? 'lineTo' : 'moveTo'](x,y));
    paint.closePath();
  }

  function openJaw(angle: number, sway: number, bob: number, color: string, art: HTMLImageElement, headShift: number) {
    if (angle<.004) return;
    paint.save();
    const offset=headShift;
    paint.translate(sway,bob+offset);
    paint.globalCompositeOperation='destination-out';
    tracePolygon(jawCut);
    paint.fill();
    paint.globalCompositeOperation='source-over';

    const loweredLip=lip.map(point=>jawPoint(point,angle));
    const interior=paint.createLinearGradient(1310,209,1340,270);
    interior.addColorStop(0,'#1e171d');
    interior.addColorStop(.6,'#170e15');
    interior.addColorStop(1,'#51303d');
    tracePolygon([...lip,...loweredLip.reverse()]);
    paint.fillStyle=interior;
    paint.fill();
    paint.save();
    paint.clip();
    for (const [x,y] of lip.slice(2,-1)) {
      tracePolygon([[x-6,y-2],[x+4,y-1],[x-1,y+14]]);
      paint.fillStyle='#c6cfbe';
      paint.fill();
    }
    paint.globalAlpha=.25;
    paint.strokeStyle=color;
    paint.lineWidth=3;
    paint.beginPath();
    paint.moveTo(...lip[3]);
    paint.lineTo(...lip[5]);
    paint.stroke();
    paint.restore();

    paint.translate(...jawHinge);
    paint.rotate(angle);
    paint.translate(-jawHinge[0],-jawHinge[1]);
    tracePolygon(jawCut);
    paint.clip();
    paint.drawImage(art, 0, -offset, ART_WIDTH, ART_HEIGHT);
    paint.restore();
  }

  function drawHead(t: number, casting: boolean, color: string, injured: boolean, art: HTMLImageElement) {
    const envelope=smooth(t/.15)*smooth((1-t)/.28);
    const angle=t*Math.PI*4;
    const elapsed=t*ELDERWYRM_DURATION.cast;
    const reach=casting ? elderwyrmCastReach(elapsed) : 0;
    const sway=casting ? launch.x*reach : Math.sin(angle)*45*envelope;
    const bob=casting ? launch.y*reach : (-6+9*Math.cos(angle))*envelope;
    const headShift=injured ? 382 : 0;
    const join=injured ? 870 : neckJoin;
    const neckShift=injured ? woundedNeckShift : (y: number)=>smooth((neckJoin-70-y)/(casting ? 220 : 250));
    const ratio = art.naturalWidth / ART_WIDTH;
    for(let y=0; y<join+15; y+=3) {
      const weight=neckShift(y);
      const next=neckShift(y+3);
      const y0=y+weight*bob;
      const height=3+(next-weight)*bob;
      paint.drawImage(art, headLeft*ratio, y*ratio, (ART_WIDTH-headLeft)*ratio, 3*ratio,
        headLeft+weight*sway, y0, ART_WIDTH-headLeft, height+.55);
    }
    if (casting) openJaw(jawAngle(elapsed),sway,bob,color,art,headShift);
    const eyeX=1378+sway, eyeY=164+bob+headShift;
    paint.save();
    paint.globalCompositeOperation='screen';
    const glow=paint.createRadialGradient(eyeX,eyeY,2,eyeX,eyeY,casting ? 49 : 36);
    glow.addColorStop(0,casting ? '#fff' : '#fffcd0');
    glow.addColorStop(.24,color);
    glow.addColorStop(1,color+'00');
    paint.globalAlpha=casting ? smooth(elapsed/125)*(1-smooth((elapsed-310)/310)) : envelope*.86;
    paint.fillStyle=glow;
    paint.fillRect(eyeX-50,eyeY-50,100,100);
    if (casting) { paint.restore(); return; }
    paint.lineWidth=2.3;
    paint.strokeStyle='#ffd25a';
    paint.beginPath();
    for(let i=0;i<=18;i++){
      const phase=t*24+i*.17, r=8+i*.78;
      const x=eyeX+Math.cos(phase)*r, y=eyeY+Math.sin(phase)*r*.58;
      paint[i ? 'lineTo' : 'moveTo'](x,y);
    }
    paint.stroke();
    paint.restore();
  }

  function clearRaw() {
    paint.resetTransform();
    paint.clearRect(0,0,raw.width,raw.height);
    paint.scale(rawScale,rawScale);
    paint.translate(...padding);
  }

  function compositeRegion(target: CanvasRenderingContext2D, {left = -Infinity, right = Infinity, bottom, feather}: Band) {
    const {width,height}=target.canvas;
    const [x,y,w,h]=elderwyrmRightBounds;
    // Reapply the sprite's inverse ground projection. The game applies the forward
    // projection to the canvas along with its own board and all other sprites.
    for(let row=0; row<height; row++){
      const gy=y+(row+.5)*h/height;
      const [x0,rawY]=sourceAt(x,gy);
      if (rawY>=bottom) break;
      const [x1]=sourceAt(x+w,gy);
      const rawWidth=x1-x0;
      const column=(rawX: number)=>Math.round(clamp((rawX-x0)/rawWidth)*width);
      const from=column(left);
      const to=column(right);
      if (to<=from) continue;
      const blend=smooth((bottom-rawY)/feather);
      const start=x0+rawWidth*from/width;
      const span=to-from;
      // Crossfade the join in the same bitmap so the still regions keep their
      // original pixels and only the outer silhouette casts a shadow.
      target.globalAlpha=blend;
      target.globalCompositeOperation='destination-out';
      target.fillRect(from,row,span,1);
      target.globalCompositeOperation='lighter';
      target.drawImage(raw,(start+padding[0])*rawScale,(rawY+padding[1])*rawScale-.5,rawWidth*span/width*rawScale,1,
        from,row,span,1);
    }
    target.globalAlpha=1;
    target.globalCompositeOperation='source-over';
  }

  return {
    draw(target: CanvasRenderingContext2D, sprite: HTMLImageElement, art: HTMLImageElement,
      kind: ElderwyrmMotionKind, progress: number, color: string, headWounded: boolean) {
      clearRaw();
      target.clearRect(0, 0, target.canvas.width, target.canvas.height);
      target.drawImage(sprite, 0, 0);
      if (kind === "tail") {
        paint.drawImage(art, 0, 0, ART_WIDTH, ART_HEIGHT);
        if (drawTail(progress, art)) compositeRegion(target, { right: 660, bottom: 616, feather: 18 });
      } else {
        drawHead(progress, kind === "cast", color, headWounded, art);
        compositeRegion(target, { left: headLeft, bottom: headWounded ? 870 : neckJoin, feather: 62 });
      }
    },
  };
}
