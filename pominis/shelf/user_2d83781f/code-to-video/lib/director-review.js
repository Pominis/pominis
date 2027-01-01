'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { probe } = require('./verify-film');
const { timeline } = require('./shot-analysis');

const text = { type:'string', minLength:1 };
const frame = { type:'integer', minimum:0 };
const ratio = { type:'number', minimum:0, maximum:1 };
const eventSchema = {
  type:'object', additionalProperties:false, required:['name'], properties:{
    name:{...text, description:'一次动作对应一个唯一名字。由实际场景状态触发'},
    frame:{...frame, description:'分镜要求的全片帧号，省略时只要求在区间内发生一次'},
    toleranceFrames:frame, inFrame:{type:'boolean',description:'动作发生时主体投影是否应与画幅相交'},
    soundTime:{type:'number',minimum:0,description:'已定位的对应声音在全片的秒数，由调用者提供'},
    maxLagMs:{type:'number',minimum:0,description:'允许音画相差的毫秒数，省略时仅列差值'}
  }
};
const directorSchema = {
  type:'object', additionalProperties:false, required:['fromFrame','toFrame','intent','outDir'],
  properties:{
    file:{...text,description:'整片本地视频，或改传 demoDir。两者选一个'},
    demoDir:{...text,description:'页面目录。按原帧率预览并在 renderAt 后读取可选 window.directorFrame'},
    root:text, page:text, query:{type:'string'}, coop:{type:'boolean'}, audio:text, noaudio:{type:'boolean'},
    fromFrame:{...frame,description:'全片帧号，从 0 开始，含此帧'}, toFrame:{...frame,description:'不含此帧'},
    intent:{...text,description:'不看提示词，观众应该看出什么变化'},
    outDir:{...text,description:'新的审片目录，写连续片段、关键图和 review.json'},
    traceFile:{...text,description:'file 模式可附同版轨迹 JSON，含 sha256、fps、frames。格式见 director-review 参考'},
    subject:{...text,description:'对应 subjects 中的目标名。框为归一化 [左,上,右,下]，可超出画幅'},
    minInFrame:{...ratio,description:'主体投影至少与多少比例的帧相交'},
    maxGapFrames:{...frame,description:'最长允许连续几帧完全出画'},
    peakWidth:{type:'array',items:ratio,minItems:2,maxItems:2,description:'区间内最大入画宽度占画宽的 [下限,上限]'},
    events:{type:'array',items:eventSchema,minItems:1,description:'要看的动作，逐项核发生帧、取景与已定位的声音'}
  }
};
const needsHuman = {
  造型:'看原尺寸图和局部。凭哪些轮廓、结构、材质或细节认出主体？',
  构图:'缩小看第一眼落点。对照参照物、留白和遮挡，尺度变化是否读得清？',
  运动:'原速连看准备、发力和余势。留意关节先后、惯性及近远层相对位移。',
  摄影:'运镜前后多看见了什么？追踪或刻意丢失主体是否传达预期情绪？',
  叙事:'先让未看分镜的人只看 clip.mp4，复述谁做了什么、产生什么结果，再对照意图。有声时复听因果。'
};
const own = (obj,key) => Object.hasOwn(obj,key);
const label = v => typeof v === 'string' && v.trim().length > 0;
const index = v => Number.isSafeInteger(v) && v >= 0;
const fraction = v => Number.isFinite(v) && v >= 0 && v <= 1;
function requireFields(o, schema) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('参数应为对象');
  for (const k of Object.keys(o)) {
    if (!own(schema.properties,k)) throw new Error('未支持的字段 ' + k);
    const s = schema.properties[k];
    if ((s.type==='string' && (typeof o[k]!=='string' || (s.minLength && !label(o[k])))) ||
        (s.type==='boolean' && typeof o[k]!=='boolean') || (s.type==='integer' && !index(o[k])) ||
        (s.type==='number' && (!Number.isFinite(o[k]) || o[k]<0 || (s.maximum!==undefined && o[k]>s.maximum)))) throw new Error('参数无效 '+k);
  }
  for (const k of schema.required) if (!own(o,k)) throw new Error('缺参数 '+k);
}
function validate(o) {
  requireFields(o,directorSchema);
  if (!!o.file === !!o.demoDir) throw new Error('file 与 demoDir 任选一个');
  if (o.file && ['root','page','query','coop','audio','noaudio'].some(k=>own(o,k))) throw new Error('页面和音轨参数仅用于 demoDir');
  if (o.traceFile && !o.file) throw new Error('traceFile 只配合 file 使用');
  if (o.fromFrame >= o.toFrame) throw new Error('审片区间为空或倒置');
  if (o.peakWidth !== undefined && (!Array.isArray(o.peakWidth) || o.peakWidth.length!==2 ||
      !o.peakWidth.every(fraction) || o.peakWidth[0]>o.peakWidth[1])) throw new Error('peakWidth 须为 0–1 内递增的两个数');
  if (o.events !== undefined && (!Array.isArray(o.events) || !o.events.length)) throw new Error('events 需要非空数组');
  const names = new Set();
  for (const e of o.events || []) {
    requireFields(e,eventSchema);
    if (names.has(e.name)) throw new Error('重复动作 '+e.name);
    names.add(e.name);
    if (e.frame!==undefined && (e.frame<o.fromFrame || e.frame>=o.toFrame)) throw new Error('事件 frame 超出审片区间');
    if (e.toleranceFrames!==undefined && e.frame===undefined) throw new Error('toleranceFrames 需要 frame');
    if (e.maxLagMs!==undefined && e.soundTime===undefined) throw new Error('maxLagMs 需要 soundTime');
  }
  if (!o.subject && (['minInFrame','maxGapFrames','peakWidth'].some(k=>own(o,k)) || o.events?.some(e=>own(e,'inFrame')))) throw new Error('取景检查需要 subject');
}

// 未上报与明确在镜后分开。只算投影框与视口的相交部分，不推断实际遮挡。
function projection(row, subject) {
  if (!row?.subjects || !own(row.subjects,subject)) return undefined;
  const box = row.subjects[subject];
  if (box === null) return null;
  if (!Array.isArray(box) || box.length!==4 || !box.every(Number.isFinite) || box[0]>box[2] || box[1]>box[3]) {
    throw new Error('第 '+row.frame+' 帧 '+subject+' 的投影框无效');
  }
  const [x0,y0,x1,y1] = box;
  const left=Math.max(0,x0), top=Math.max(0,y0), right=Math.min(1,x1), bottom=Math.min(1,y1);
  if (left>=right || top>=bottom) return null;
  return { left,top,right,bottom,width:right-left,full:x0>=0 && y0>=0 && x1<=1 && y1<=1 };
}
function inspect(o, rows, times, withAudio) {
  const checks = [], events = [];
  function check(id, value, actual, expected) {
    checks.push({id,status:value==null?'unchecked':value?'pass':'fail',actual,expected});
  }
  const first = o.fromFrame, n = o.toFrame-first;
  const samples = Array.from({length:n},(_,i)=>rows.get(first+i));
  const boxes = o.subject ? samples.map(r=>projection(r,o.subject)) : [];
  let tracking = null, detailBox = null;
  if (o.subject) {
    let missingFrames=0, inFrame=0, fullyInFrame=0, gap=0, peakWidth=0, peakFrame=null;
    let longestGap = {fromFrame:null,toFrame:null,frames:0};
    for (const [i,box] of boxes.entries()) {
      const f = first+i;
      if (box === null) {
        gap++;
        if (gap>longestGap.frames) longestGap={fromFrame:f+1-gap,toFrame:f+1,frames:gap};
        continue;
      }
      gap=0;
      if (box === undefined) { missingFrames++; continue; }
      inFrame++;
      if (box.full) fullyInFrame++;
      if (box.width>peakWidth) { peakWidth=box.width; peakFrame=f; }
      // 取景峰值可能只露出一部分。看造型优先用完整入画、画内面积最大的帧。
      const area=box.width*(box.bottom-box.top);
      if (!detailBox || (box.full && !detailBox.full) || (box.full===detailBox.full && area>detailBox.area)) {
        detailBox={...box,frame:f,area};
      }
    }
    const complete = missingFrames===0;
    tracking = {subject:o.subject,frames:n,missingFrames,inFrame,fullyInFrame,longestGap,peakFrame,
      peakWidth:missingFrames===n?null:peakWidth};
    // 缺帧时只判已经确定的违约，不凭不完整样本宣告符合目标。
    if (o.minInFrame!==undefined) check('minInFrame',complete ? inFrame/n>=o.minInFrame :
      (inFrame+missingFrames)/n<o.minInFrame ? false : null, {inFrame,frames:n,missingFrames},o.minInFrame);
    if (o.maxGapFrames!==undefined) check('maxGapFrames',longestGap.frames>o.maxGapFrames ? false : complete?true:null,longestGap.frames,o.maxGapFrames);
    if (o.peakWidth) {
      const [min,max]=o.peakWidth;
      check('peakWidth',peakWidth>max+1e-9 ? false : complete?peakWidth+1e-9>=min:null,tracking.peakWidth,o.peakWidth);
    }
  }
  const missingEvents = samples.filter(s=>s?.events===undefined).length;
  for (const e of o.events || []) {
    const frames = [];
    samples.forEach((s,i)=>{ if (s?.events?.includes(e.name)) frames.push(first+i); });
    const one = frames.length===1, f=frames[0];
    const onTime = one && (e.frame===undefined || Math.abs(f-e.frame)<=(e.toleranceFrames??0));
    const observed = {name:e.name,frames,missingFrames:missingEvents};
    check('event.'+e.name,frames.length>1 || (one && !onTime) ? false : missingEvents?null:onTime,
      frames,e.frame===undefined?'区间内一次':{frame:e.frame,toleranceFrames:e.toleranceFrames??0});
    if (e.inFrame!==undefined) {
      const box = boxes[f-first];
      observed.inFrame = one && box!==undefined ? box!==null : null;
      check('inFrame.'+e.name,observed.inFrame===null?null:observed.inFrame===e.inFrame,observed.inFrame,e.inFrame);
    }
    if (e.soundTime!==undefined) {
      observed.soundTime = e.soundTime;
      observed.lagMs = one ? Math.round((e.soundTime-times[f-first])*1e6)/1000 : null;
      if (e.maxLagMs!==undefined) check('sound.'+e.name,!withAudio?false:!one?null:Math.abs(observed.lagMs)<=e.maxLagMs,
        withAudio?observed.lagMs:'无音轨',e.maxLagMs);
    }
    events.push(observed);
  }
  const insufficient = tracking?.missingFrames>0 || checks.some(c=>c.status==='unchecked');
  const status = checks.some(c=>c.status==='fail')?'revise':insufficient?'insufficient':'needs_review';
  return { status, tracking, events, checks, detailBox };
}

async function digest(file) {
  const hash=createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
async function readTrace(o, timeline, sourceSha256) {
  const data=JSON.parse(fs.readFileSync(o.traceFile,'utf8'));
  if (!Array.isArray(data?.frames)) throw new Error('traceFile 缺少 frames 数组');
  if (!Number.isFinite(data.fps) || Math.abs(data.fps-timeline.fps)>1e-6) throw new Error('轨迹 fps 与视频不符');
  if (sourceSha256!==data.sha256) throw new Error('轨迹 sha256 与这版视频不符');
  return data.frames.map(sample=>({sample,expected:sample?.frame}));
}
function indexSamples(samples,total) {
  const rows = new Map();
  for (const {sample,expected} of samples) {
    if (!index(sample?.frame) || sample.frame!==expected || sample.frame>=total) throw new Error('观测 frame 无效或未跟随当前帧 '+expected);
    if (rows.has(sample.frame)) throw new Error('轨迹帧重复 '+sample.frame);
    if (sample.events!==undefined && (!Array.isArray(sample.events) || !sample.events.every(label) || new Set(sample.events).size!==sample.events.length)) {
      throw new Error('第 '+sample.frame+' 帧 events 应为不重复的动作名数组');
    }
    if (sample.subjects!==undefined && (!sample.subjects || typeof sample.subjects!=='object' || Array.isArray(sample.subjects))) throw new Error('subjects 需要按名称提供投影框');
    rows.set(sample.frame,sample);
  }
  return rows;
}

async function saveTrace(traceFile, file, samples, fps, total) {
  const rows=indexSamples(samples,total);
  const actual=timeline(file);
  if (actual.times.length!==total || actual.times.some((t,i)=>Math.abs(t-i/fps)>.001)) {
    throw new Error('成片帧数或呈现时间与页面不符，未写入轨迹');
  }
  // 并行渲染的到达次序无关。没有观测的帧留空，复核时按缺测处理。
  const frames=[...rows.values()].sort((a,b)=>a.frame-b.frame);
  const data={sha256:await digest(file),fps:actual.fps,frames};
  fs.writeFileSync(traceFile,JSON.stringify(data)+'\n',{flag:'wx'});
  return {traceFile,observedFrames:frames.length};
}

function ff(args) {
  execFileSync('ffmpeg',['-v','error','-xerror','-nostdin','-n',...args],{stdio:['ignore','ignore','pipe']});
}
function cutClip(t, first, end, out) {
  const streams = probe(t.src).streams;
  const start = Number(streams.find(s=>s.codec_type==='video').start_time || 0);
  const a=start+t.times[first], b=start+(t.times[end]??t.duration);
  const args=['-copyts','-i',t.src,'-map','0:v:0','-vf',`trim=start_frame=${first}:end_frame=${end},setpts=PTS-STARTPTS`,
    '-fps_mode','passthrough','-c:v','libx264','-preset','fast','-crf','14'];
  if (streams.some(s=>s.codec_type==='audio')) {
    args.push('-map','0:a:0','-af',`atrim=start=${a}:end=${b},asetpts=PTS-(${a})/TB`,'-c:a','aac','-b:a','256k');
  }
  ff([...args,out]);
}
function keyImages(o, source, offset, review, dir) {
  const {fromFrame:a,toFrame:b}=o;
  const frames=new Set([a,Math.floor((a+b-1)/2),b-1]);
  if (review.tracking?.peakFrame!=null) frames.add(review.tracking.peakFrame);
  if (review.detailBox) frames.add(review.detailBox.frame);
  for (const e of o.events || []) if (e.frame!==undefined) frames.add(e.frame);
  for (const e of review.events) if (e.frames.length) frames.add(e.frames[0]);
  const ordered=[...frames].sort((x,y)=>x-y);
  const select=ordered.map(f=>`eq(n\\,${f-offset})`).join('+');
  ff(['-i',source,'-map','0:v:0','-vf','select='+select,'-fps_mode','passthrough','-frames:v',String(ordered.length),
    '-start_number','0',path.join(dir,'still-%04d.png')]);
  const stills=ordered.map((frame,i)=>{
    const file=path.join(dir,'f'+String(frame).padStart(6,'0')+'.png');
    fs.renameSync(path.join(dir,'still-'+String(i).padStart(4,'0')+'.png'),file);
    return {frame,file};
  });
  let detail=null;
  if (review.detailBox) {
    const {left,top,right,bottom,frame,full}=review.detailBox;
    const still=stills.find(s=>s.frame===frame);
    const {width:w,height:h}=probe(still.file).streams[0];
    const x=Math.floor(w*left), y=Math.floor(h*top);
    const width=Math.ceil(w*right)-x, height=Math.ceil(h*bottom)-y;
    const file=path.join(dir,'detail.png');
    ff(['-i',still.file,'-vf',`crop=${width}:${height}:${x}:${y}`,'-frames:v','1',file]);
    detail={frame,file,x,y,width,height,fullyInFrame:full};
  }
  return {stills,detail};
}

async function directorReview(o) {
  validate(o);
  const {fromFrame,toFrame}=o;
  const dir=path.resolve(o.outDir), clip=path.join(dir,'clip.mp4');
  if (fs.existsSync(dir)) throw new Error('审片目录已存在，请指定新目录');
  let rows, times, fps, sourceSha256, t;
  if (o.file) {
    t=timeline(o.file);
    if (toFrame>t.times.length) throw new Error('审片区间超出视频');
    sourceSha256=await digest(t.src);
    rows=indexSamples(o.traceFile?await readTrace(o,t,sourceSha256):[],t.times.length);
    times=t.times.slice(fromFrame,toFrame);
    fps=t.fps;
  }
  fs.mkdirSync(path.dirname(dir),{recursive:true});
  fs.mkdirSync(dir);
  if (o.file) {
    cutClip(t,fromFrame,toFrame,clip);
  } else {
    const samples=o.subject || o.events ? [] : null;
    const { renderPreview }=require('./cdp-render');
    const rendered=await renderPreview({...o,scale:1,out:clip},{fromFrame,toFrame,samples});
    rows=indexSamples(samples||[],toFrame);
    fps=rendered.fps;
    times=Array.from({length:toFrame-fromFrame},(_,i)=>(fromFrame+i)/fps);
  }
  const actual=timeline(clip);
  if (actual.times.length!==times.length || actual.times.some((t,i)=>Math.abs(t-(times[i]-times[0]))>.001)) {
    throw new Error('预览帧数或呈现时间与原区间不符，不能作为连续证据');
  }
  const withAudio=probe(clip).streams.some(s=>s.codec_type==='audio');
  const review=inspect(o,rows,times,withAudio);
  const pictures=keyImages(o,o.file?path.resolve(o.file):clip,o.file?0:fromFrame,review,dir);
  const report={
    status:review.status, intent:o.intent, source:path.resolve(o.file || o.demoDir), sourceSha256,
    evidence:o.file?(o.traceFile?'external_trace':'video_only'):'renderAt',
    preview:{file:clip,sha256:await digest(clip),fromFrame,toFrame,frames:times.length,fps,withAudio}, ...pictures,
    tracking:review.tracking,events:review.events,checks:review.checks,needsHuman,
    boundary:'检查只针对声明的区间和目标。投影框不能证明像素可见，声音时间由调用者提供，正偏移表示声音在后。已生成片段和关键帧，未代替观看、试听或盲看。',
    reportFile:path.join(dir,'review.json')
  };
  fs.writeFileSync(report.reportFile,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  return report;
}

const directorShotsSchema = {
  type:'array',minItems:1,description:'从原分镜逐段列出全片帧区间，附本版 file 模式的 review.json。漏项保留区间，结果单列在 director',
  items:{type:'object',additionalProperties:false,required:['fromFrame','toFrame'],
    properties:{fromFrame:frame,toFrame:frame,reportFile:text}}
};
async function verifyDirectorShots(file, plan, total) {
  if (!Array.isArray(plan) || !plan.length) throw new Error('directorShots 需要非空数组');
  const sha=total ? await digest(file) : null;
  const shots=[];
  for (const entry of plan) {
    requireFields(entry,directorShotsSchema.items);
    const {fromFrame,toFrame,reportFile}=entry;
    const shot={fromFrame,toFrame,status:'insufficient'};
    shots.push(shot);
    if (!total || toFrame<=fromFrame || toFrame>total) { shot.reason='无法核对区间或超出成片'; continue; }
    if (!reportFile) { shot.reason='未提供审片记录'; continue; }
    try {
      const r=JSON.parse(fs.readFileSync(reportFile,'utf8'));
      const p=r.preview;
      if (r.sourceSha256!==sha) throw new Error('记录不属于这版成片，请用 file 复查');
      if (p?.fromFrame!==fromFrame || p.toFrame!==toFrame || p.frames!==toFrame-fromFrame) throw new Error('片段与声明区间不符');
      const clip=path.join(path.dirname(reportFile),'clip.mp4');
      if (p.sha256!==await digest(clip) || timeline(clip).times.length!==p.frames) throw new Error('片段已改变或不完整');
      if (!['needs_review','revise','insufficient'].includes(r.status) || !Array.isArray(r.checks)) throw new Error('审片记录缺项');
      shot.status=r.status;
      shot.intent=r.intent;
      shot.pending=r.checks.filter(c=>c.status!=='pass').map(c=>c.id);
    } catch(e) { shot.reason=e.message; }
  }
  const status=shots.some(s=>s.status==='revise')?'revise':shots.some(s=>s.status==='insufficient')?'insufficient':'needs_review';
  return {status,shots,needsHuman,boundary:'只核所列区间、成片和连续片段的一致性，沿用记录中已声明的检查项。无法证明实际观看或观众已看懂。'};
}
module.exports={directorReview,directorSchema,verifyDirectorShots,directorShotsSchema,saveTrace};
