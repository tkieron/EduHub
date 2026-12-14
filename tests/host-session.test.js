'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const root=path.join(__dirname,'..');
const runtime=fs.readFileSync(path.join(root,'session.js'),'utf8');
const key='eduhub:session:a_test';

function open(storage,version='1.0') {
  const listeners={},notices=[];
  const window={addEventListener(name,fn){listeners[name]=fn;}};
  const document={currentScript:{dataset:{installation:'a_test',version}},
    body:{append(node){notices.push(node);}},getElementById:()=>notices.at(-1),
    createElement:()=>({setAttribute(){},style:{}}),addEventListener(){}};
  vm.runInNewContext(runtime,{window,document,localStorage:storage,MutationObserver:class{observe(){}},queueMicrotask});
  let data=null,done=false;
  window.EduHub.registerLesson({
    capture:()=>done?{phase:'done'}:data?{phase:'play',position:data.index+1,total:3,data}:null,
    restore:value=>{data=value;}
  });
  return {draft:()=>data,input(value){data=value;listeners.input();},write(value){data=value;listeners.pagehide();},finish(){done=true;listeners.pagehide();},notices};
}
function memory() {
  const records=new Map();
  return {getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v)};
}
test('a cold host restores a draft; an older tab cannot overwrite updated points or erase a completed round',()=>{
  const disk=memory(),a=open(disk);
  a.write({index:0,text:'abc',points:0});
  const b=open(disk);
  assert.equal(b.draft().text,'abc');
  b.write({index:1,text:'nowa',points:2});
  a.finish();
  assert.equal(a.notices.length,1);
  assert.equal(open(disk).draft().points,2);
  b.finish();assert.equal(open(disk).draft(),null);
  assert.equal(JSON.parse(disk.getItem(key)).phase,'done');
});
test('a typed answer reaches storage on the input event without a blur, render or pagehide',()=>{
  const disk=memory(),tab=open(disk);
  tab.input({index:0,text:'niezatwierdzona odpowiedź'});
  assert.equal(open(disk).draft().text,'niezatwierdzona odpowiedź');
});
test('incompatible releases and unreadable storage keep the initial screen usable',()=>{
  const disk=memory(),a=open(disk);
  a.write({index:0,text:'pierwsza'});
  assert.equal(open(disk,'2.0').draft(),null);
  assert.equal(open(disk).draft().text,'pierwsza');
  disk.setItem(key,'{');
  const b=open(disk);assert.equal(b.draft(),null);
  b.write({index:0,text:'nowa'});
  assert.equal(open(disk).draft().text,'nowa');
  const c=open({getItem(){throw Error('Denied');},setItem(){throw Error('Denied');}});
  c.write({index:0,text:'lokalnie'});assert.equal(c.draft().text,'lokalnie');assert.equal(c.notices.length,1);
});
test('all immutable catalog scripts have a working registration point, including identical manual installations',async()=>{
  const sandbox={crypto:webcrypto,TextEncoder};
  vm.runInNewContext(fs.readFileSync(path.join(root,'lesson-compat.js'),'utf8'),sandbox);
  const catalog=path.join(root,'catalog','apps');
  for(const id of fs.readdirSync(catalog)){
    for(const version of fs.readdirSync(path.join(catalog,id))){
      const html=fs.readFileSync(path.join(catalog,id,version,'index.html'),'utf8');
      const known=await sandbox.identifyLegacyLesson({html:html.replace('<head>','<head>\n<!-- local metadata -->')});
      assert.equal(known.catalogId,id);assert.equal(known.version,version);
      const bridged=sandbox.attachLegacyLesson(html,known);
      assert.notEqual(bridged,html,id+' '+version);
      const code=[...bridged.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].at(-1)[1];
      assert.match(code,/EduHub\.registerLesson/);
      new vm.Script(code,{filename:id+'-'+version});
    }
  }
  const unknown={html:'<script>const unrelated = true;</script>'};
  assert.equal(await sandbox.identifyLegacyLesson(unknown),unknown);
});
