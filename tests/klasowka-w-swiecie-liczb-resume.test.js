const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createHash}=require('node:crypto');
const root=path.join(__dirname,'..');
const catalog=JSON.parse(fs.readFileSync(path.join(root,'catalog/catalog.json')));
const entry=catalog.apps.find(e=>e.id==='klasowka-w-swiecie-liczb');
const html=fs.readFileSync(path.join(root,entry.html),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const id='a_'+'1'.repeat(24);
const key='eduhub:resume:'+id;
const createStore=()=>new Map();
function openLesson(store,hash='',writeBlocked=false){
 const listeners={},nodes=new Map();
 function node(id){
  if(!nodes.has(id))nodes.set(id,{hidden:false,innerHTML:'',open:false,focus(){},select(){},showModal(){this.open=true},close(){this.open=false},addEventListener(type,fn){listeners[type]=fn},querySelector(s){return s==='.landscape'?null:node(s)}});
  return nodes.get(id);
 }
 const context=vm.createContext({document:{getElementById:node,addEventListener(){}},window:{scrollTo(){},addEventListener(type,fn){listeners[type]=fn}},location:{pathname:'/EduHub/apps/'+id+'/',hash},localStorage:{getItem:k=>store.get(k)??null,setItem(k,v){if(writeBlocked)throw Error('quota');store.set(k,v)}}});
 vm.runInContext(script,context);
 const run=s=>vm.runInContext(s,context);
 return {run,node,listeners,act:(a,props={})=>run('onAction({dataset:'+JSON.stringify({act:a,...props})+'})'),input:(i,value)=>listeners.input({target:{dataset:{input:i},value,classList:{remove(){}}}}),state:()=>JSON.parse(run('JSON.stringify(game)'))};
}

test('catalog checksums and restore capability match the published HTML',()=>{
 assert.equal(createHash('sha256').update(html).digest('hex'),entry.sha256);
 assert.equal(Buffer.byteLength(html),entry.sizeBytes);
 assert.ok(html.includes('<meta name="eduhub:version" content="'+entry.version+'">'));
 assert.ok(html.includes('<meta name="eduhub:resume" content="1">'));
});

test('cold start restores the generated questions, a partially corrected draft and score exactly once',()=>{
 const store=createStore(),old=openLesson(store);old.act('trip');
 old.act('choice',{i:0,j:1});old.input(1,'200');old.act('check');old.input(1,'20 300');
 const during=old.state();const fresh=openLesson(store);
 assert.match(fresh.node('app').innerHTML,/Przywróć lekcję/);fresh.act('resume');
 assert.deepEqual(fresh.state(),during);
 fresh.act('check');assert.equal(fresh.state().results[0].points,1);
 const fromHub=openLesson(store,'#przywroc-lekcje');
 assert.equal(fromHub.state().entry.done,true);fromHub.act('check');fromHub.act('next');
 assert.equal(fromHub.state().results.length,1);assert.equal(fromHub.state().index,1);
});

test('manual pause and cancelling a replacement preserve the previous round; only confirmation replaces it',()=>{
 const store=createStore(),tab=openLesson(store);tab.act('mystery');tab.input(0,'3500');
 const raw=store.get(key);
 tab.act('home');tab.act('leave');tab.act('trip');
 assert.equal(tab.node('replaceRound').open,true);tab.act('cancelNew');assert.equal(store.get(key),raw);
 tab.act('resume');assert.equal(tab.state().entry.values[0],'3500');
 tab.act('home');tab.act('leave');tab.act('trip');tab.act('confirmNew');
 assert.equal(tab.state().kind,'trip');assert.equal(tab.state().index,0);
});

test('partial clocks, word orders and selected axis points survive before grading',()=>{
 for(const [factory,actions] of [
  ['clock(3)',[['hand',{i:8}]]],
  ['numbers(0)',[['add',{i:0,j:0}],['add',{i:0,j:1}]]],
  ['axis(3)',[['mark',{i:2}],['axisfield',{i:2}]]]
 ]){
  const store=createStore(),tab=openLesson(store);const topic=factory.split('(')[0];tab.run("start('train',[{..."+factory+",topic:'"+topic+"'}])");
  for(const [action,props] of actions)tab.act(action,props);
  const expected=tab.state();assert.deepEqual(openLesson(store,'#przywroc-lekcje').state(),expected);
 }
});

test('a completed round reopens as a report and retries keep their own saved question',()=>{
 const store=createStore(),tab=openLesson(store);tab.act('mystery');const count=tab.state().qs.length;
 for(let i=0;i<count;i++){tab.act('reveal');tab.act('next')}
 const finished=openLesson(store);assert.match(finished.node('app').innerHTML,/Zobacz ostatni wynik/);
 finished.act('resume');assert.equal(finished.run('screen'),'report');
 finished.act('retry');assert.equal(finished.state().kind,'retry');
 const resumed=openLesson(store,'#przywroc-lekcje');assert.deepEqual(resumed.state(),finished.state());
});

test('an outdated tab cannot replace progress written from another tab',()=>{
 const store=createStore(),old=openLesson(store);old.act('trip');const latest=openLesson(store,'#przywroc-lekcje');
 latest.input(1,'1234');old.input(1,'2');assert.equal(old.run('screen'),'home');
 assert.equal(JSON.parse(store.get(key)).game.entry.values[1],'1234');old.act('resume');
 assert.equal(old.state().entry.values[1],'1234');
});

test('malformed or inaccessible storage leaves the application usable',()=>{
 for(const bad of ['{','{"schema":99}','{"schema":1,"screen":"play","game":{}}']){
  const store=createStore();store.set(key,bad);const tab=openLesson(store,'#przywroc-lekcje');
  assert.equal(tab.run('screen'),'home');tab.act('start');assert.equal(tab.state().qs.length,25);
 }
 const tab=openLesson(createStore(),'',true);tab.act('trip');tab.input(1,'33');
 assert.equal(tab.node('saveStatus').hidden,false);tab.act('home');tab.act('leave');tab.act('resume');
 assert.equal(tab.state().entry.values[1],'33');
});

test('hub resumes a saved round by installation ID and traverses existing history for unsaved legacy lessons',()=>{
 const shell=fs.readFileSync(path.join(root,'app.js'),'utf8');
 const render=shell.slice(shell.indexOf('  function renderResumeLesson()'),shell.indexOf('  function renderLibrary()'));
 const wrap={hidden:true,rows:[],append(row){this.rows.push(row)},replaceChildren(){this.rows=[]}};
 const lesson={id,catalogId:entry.id,name:entry.name,html};
 const forward={key:'old-page',url:'https://example.test/apps/'+id+'/'};
 const store=createStore(),actions=[];
 const nav={currentEntry:{index:0},entries:()=>[{},forward],traverseTo(k){actions.push(k);return {finished:Promise.resolve()}}};
 const sandbox=vm.createContext({window:{navigation:nav},currentApps:[lesson],localStorage:{getItem:k=>store.get(k)??null},$:()=>wrap,
  el:(tag,cls,text)=>({text,children:[],append(...nodes){this.children.push(...nodes)}}),appUrl:()=>forward.url,launchApp:(k,resume)=>actions.push([k,resume])});
 const refresh=()=>vm.runInContext(render+'\nrenderResumeLesson()',sandbox);
 refresh();assert.equal(wrap.rows[0].children[0].text,'Wróć do poprzednio otwartej lekcji');wrap.rows[0].children[0].onclick();
 assert.deepEqual(actions.pop(),'old-page');
 const tab=openLesson(store);tab.act('trip');refresh();
 assert.equal(wrap.rows[0].children[0].text,'Przywróć lekcję');wrap.rows[0].children[0].onclick();assert.deepEqual(actions.pop(),[id,true]);
 while(tab.run('screen')==='play'){tab.act('reveal');tab.act('next')}
 refresh();assert.equal(wrap.hidden,true);
 store.clear();nav.entries=()=>[{}];refresh();assert.equal(wrap.hidden,true);
});
