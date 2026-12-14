// Adapters for the immutable mono-HTML releases already on devices. Functions are
// inserted in the original script scope so even private, generated decks survive.
const legacyLessons = {
  'misja-liczby-i-os': {
    versions:['1.1.0'],
    bind() {
      EduHub.registerLesson({
        capture:() => state.screen === 'play' ? round(state.index,state.questions,state) : ended(state.screen==='end'),
        restore(data) {
          Object.assign(state,data);
          if (['listening','processing'].includes(state.voice?.status)) state.voice.status='idle';
          state.answerLock=false;
          render();
        }
      });
    }
  },
  'english-quest-together4-unit1': {
    versions:['1.6'],
    bind() {
      EduHub.registerLesson({
        capture() {
          if (!$('quizScreen').classList.contains('active')) return ended($('resultScreen').classList.contains('active'));
          const panel=$('feedback');
          const feedback=!aiBusy && !session.done[session.at] && panel.querySelector('b') ? {
            title:panel.querySelector('b').textContent, message:panel.querySelector('p')?.textContent || '',
            variant:panel.classList.contains('error')?'error':'warning',offline:!$('offlineCheck').classList.contains('hidden')
          } : null;
          return round(session.at,session.questions,{session,mode,count,topics:[...selected],draft:$('answerInput').value,feedback});
        },
        restore(d) {
          session=d.session; mode=d.mode; count=d.count; selected=new Set(d.topics);
          sessionGeneration++;
          showScreen('quizScreen'); renderQuestion();
          $('answerInput').value=d.draft;
          if (d.feedback) {
            showFeedback(d.feedback.title,d.feedback.message,d.feedback.variant);
            $('offlineCheck').classList.toggle('hidden',!d.feedback.offline);
          }
        }
      });
    }
  },
  'okiem-badacza': {
    versions:['1.8'],
    bind() {
      EduHub.registerLesson({
        capture() {
          if (state.view!=='quiz') return ended(state.view==='results');
          const {session,chosen,mode,level,count,includeOpen,selection,sequence,pairs,essay,delayUntil} = state;
          return round(session.index,session.questions,{session,chosen,mode,level,count,includeOpen,selection,sequence,pairs,essay,delayUntil});
        },
        restore(d) { Object.assign(state,d,{loading:false}); renderQuiz(false); }
      });
    }
  },
  'praca-klasowa-rozdzial-2': {
    versions:['1.0.0','1.1.0'], privateScope:true,
    bind() {
      EduHub.registerLesson({
        capture() {
          const s=state.active;
          return s ? round(s.cursor,s.ids,s) : ended(page==='result');
        },
        restore(s) { state.active=s; page='round'; renderRound(); },
        migrate() { if (state.active) { page='round'; renderRound(); } }
      });
    }
  },
  'klasowka-w-swiecie-liczb': {
    versions:['1.0.0','1.1.0'],
    bind() {
      EduHub.registerLesson({
        capture() {
          if (!game || screen==='home') return null;
          const data={schema:1,screen,game};
          return screen==='report' ? {phase:'done',data} : round(game.index,game.qs,data);
        },
        restore(d) { game=d.game; screen=d.screen; paint(true); },
        migrate() {
          if (typeof savedLesson!=='undefined' && savedLesson?.screen==='play') {
            game=savedLesson.game; screen='play'; paint(true);
          }
        }
      });
    }
  },
  'misja-historia-czas': {
    versions:['1.0'],
    bind() {
      EduHub.registerLesson({
        capture() {
          if ($('game').classList.contains('hidden')) return ended(!$('finish').classList.contains('hidden'));
          return round(index,questions,{questions,index,score,answers,selected,sequence,mode,locked,draft:$('numeric')?.value});
        },
        restore(d) {
          questions=d.questions; index=d.index; mode=d.mode;
          // Rebuild the feedback using the pure, local grading step only.
          answers=d.locked?d.answers.slice(0,-1):d.answers;
          score=d.score-Number(d.locked && d.answers.at(-1)?.ok);
          $('start').classList.add('hidden'); $('game').classList.remove('hidden'); show();
          if ($('numeric')) $('numeric').value=d.draft;
          const buttons=[...document.querySelectorAll('#choices button,#axis button,#order button')];
          for (const value of current.type==='order'?d.sequence:[d.selected]) buttons.find(b=>b.textContent===value)?.click();
          if (d.locked) check();
        }
      });
    }
  },
  'przebrala-sie-miarka': {
    versions:['1.6'], privateScope:true,
    bind() {
      const indicators=['feedback','hint','check','next','errors','showHint','speak','mascotLine','mascotSub'];
      EduHub.registerLesson({
        capture() {
          if ($('game').classList.contains('hidden')) return ended(!$('report').classList.contains('hidden'));
          const ui={};
          for(const id of indicators) if ($(id)) ui[id]=controlState($(id));
          return round(index,tasks,{tasks,index,points,mistakes,attempts,finished,chosen,order,history,exam,voice,focusTypes,streak,soundOn,ui,draft:$('numberAnswer')?.value});
        },
        restore(d) {
          ({tasks,index,points,history,exam,voice,focusTypes,streak,soundOn}=d);
          for(const id of ['start','settings','report']) $(id).classList.add('hidden');
          $('game').classList.remove('hidden'); updateStreak(); render();
          ({mistakes,attempts,finished,chosen,order}=d); drawAnswer();
          if ($('numberAnswer')) $('numberAnswer').value=d.draft;
          for(const btn of document.querySelectorAll('#answerArea .choice')) btn.classList.toggle('selected',btn.textContent===chosen);
          for(const [id,props] of Object.entries(d.ui)) restoreControl($(id),props);
          updateWorldProgress(index+Number(finished));
        }
      });
    }
  },
  'tajemnica-siedmiu-przypadkow': {
    versions:['1.4','1.5'],
    bind() {
      function fields() { return [...document.querySelectorAll('#options input,#options .option,.task-actions,.checkbtn')]; }
      EduHub.registerLesson({
        capture() {
          if ($('game').classList.contains('hidden')) return ended(!$('end').classList.contains('hidden'));
          return round(idx,deck,{
            deck,idx,score,errors,firstErrors:[...firstErrors],retryMode,stats,attempt,locked,
            wrong:wrongQuestions.map(q=>deck.indexOf(q)),draft:eduDraft?.get(),
            fields:fields().map(node=>({label:node.textContent,...controlState(node,false)})),
            feedback:controlState($('feedback')),next:controlState($('next'))
          });
        },
        restore(d) {
          ({deck,idx,score,errors,retryMode,stats}=d);
          firstErrors=new Set(d.firstErrors); wrongQuestions=d.wrong.map(i=>deck[i]).filter(Boolean);
          show('game'); render(); attempt=d.attempt; locked=d.locked;
          if (d.draft) eduDraft?.set(d.draft);
          const options=[...document.querySelectorAll('#options .option')];
          for (const item of d.fields) {
            const btn=options.find(b=>b.textContent===item.label);
            if (btn) $('options').append(btn);
          }
          const nodes=fields();
          d.fields.forEach((props,i)=>{
            const node=nodes[i]?.classList.contains('option') ? nodes.find(b=>b.textContent===props.label) : nodes[i];
            if (node) restoreControl(node,props);
          });
          if (d.locked && deck[idx].type==='decline' && !eduDraft) {
            document.querySelectorAll('#options input.wrong').forEach(input=>{
              const row=[...document.querySelectorAll('#options input')].indexOf(input);
              const note=document.createElement('div'); note.className='formresult';
              note.textContent='✓ '+deck[idx].forms[row]; input.after(note);
            });
          }
          restoreControl($('feedback'),d.feedback); restoreControl($('next'),d.next);
          $('topscore').textContent='⭐ '+score+' pkt';
        }
      });
    }
  }
};

function round(index,questions,data) { return {phase:'play',position:index+1,total:questions.length,data}; }
function ended(done) { return done?{phase:'done'}:null; }
function controlState(node,withText=true) {
  return {className:node.className,disabled:node.disabled,hidden:node.hidden,value:node.tagName==='INPUT'?node.value:undefined,text:withText?node.textContent:undefined};
}
function restoreControl(node,p) {
  node.className=p.className; node.hidden=p.hidden;
  if (typeof p.disabled==='boolean') node.disabled=p.disabled;
  if (p.value!==undefined) node.value=p.value;
  if (p.text!==undefined && node.textContent!==p.text) node.textContent=p.text;
}

// The old noun game keeps the current exercise in closures. Bind those three
// values alongside its existing renderers, without replaying any answers.
function exposeNounDraft(source) {
  return source.replace('function render(){','var eduDraft; function render(){eduDraft=null;')
    .replace('const choices=[];let reviewing=false;', 'const choices=[];let reviewing=false;eduDraft={get:()=>({reviewing}),set:d=>{reviewing=d.reviewing}};')
    .replace('const inputs=[],fixed=new Set();let reviewing=false;', 'const inputs=[],fixed=new Set();let reviewing=false;eduDraft={get:()=>({reviewing,fixed:[...fixed]}),set:d=>{reviewing=d.reviewing;d.fixed.forEach(i=>fixed.add(i))}};')
    .replace('function place(row,id){', `eduDraft={
      get:()=>({order,slots,selected,finished,review,fixed:[...fixed],help:help.textContent,tries:typeof tries==='number'?tries:0,own:typeof selfSolved==='undefined'?[]:[...selfSolved]}),
      set:d=>{order.splice(0,order.length,...d.order);slots.splice(0,slots.length,...d.slots);selected=d.selected;finished=d.finished;review=d.review;d.fixed.forEach(i=>fixed.add(i));
        if(typeof tries==='number')tries=d.tries;if(typeof selfSolved!=='undefined')d.own.forEach(i=>selfSolved.add(i));
        draw();if(finished)controls.remove();help.textContent=d.help;}
    };function place(row,id){`);
}

// Older manual installs have no catalog ID and may have edited HTML metadata.
// Only bind a legacy adapter when the executable script matches a shipped release.
const legacyScripts = new Map([
  ['4daada82fa452d7e790715b88b049fbeda5684421baa38abbad1660317799eae',['english-quest-together4-unit1','1.6']],
  ['48973a7fa5ab92ec753432400d0f68068731f3b4fd0f0369d06d4d943305e1ed',['klasowka-w-swiecie-liczb','1.0.0']],
  ['08d68d810e366947ff91f5406a309cb0944af250af1fdc11c4a54495b8ed1227',['klasowka-w-swiecie-liczb','1.1.0']],
  ['347fb17c3621ed10b6bcfde1eff349acbffd5b5ef395c6e2d00e1fbbbfa53ab9',['misja-historia-czas','1.0']],
  ['e58640f1108f2f826c9ec66f8ba293253310e3237328ef1a61e7a55e72d5c0db',['misja-liczby-i-os','1.1.0']],
  ['19fe9a118ebb1d01ba76bf9b35f99eeffbb6f4828bbe77a608d4e76dae58f4dc',['okiem-badacza','1.8']],
  ['3093f7ea0e6a58a56b1fce311ae8b7e37fa619444350d72affd8bbf83b87fa3c',['praca-klasowa-rozdzial-2','1.0.0']],
  ['52bca765d18c3cef988d4d0ff0954286984b518bf0a2383db7f846cac0f32a3b',['praca-klasowa-rozdzial-2','1.1.0']],
  ['4c67c37d714114a6a9d1741873d8d26bb980af3714cdb4793f6af19ca41cb134',['przebrala-sie-miarka','1.6']],
  ['de081f6db96fac0a66d8a802b09a282e1b702030ec65479420e90e2c44882bc1',['tajemnica-siedmiu-przypadkow','1.4']],
  ['a1502bfda7229fed00a9101be1ed8ecaf09bea25493cfd86374e5d6920b04af7',['tajemnica-siedmiu-przypadkow','1.5']],
]);
async function identifyLegacyLesson(app) {
  if (app.catalogId) return app;
  const scripts=[...app.html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
  const last=scripts.at(-1)?.[1];
  if (!last) return app;
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(last.replace(/\r\n/g,'\n')));
  const key=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  const match=legacyScripts.get(key);
  return match?{catalogId:match[0],version:match[1]}:app;
}

function attachLegacyLesson(html,app) {
  const adapter=legacyLessons[app.catalogId];
  if (!adapter || !adapter.versions.includes(app.version)) return html;
  const last=html.toLowerCase().lastIndexOf('</script>');
  if (last<0) return html;
  let body=html.slice(0,last);
  if (app.catalogId==='tajemnica-siedmiu-przypadkow') body=exposeNounDraft(body);
  if (app.catalogId==='klasowka-w-swiecie-liczb' && app.version==='1.1.0') {
    // Read the pre-0.9 save once. In the hosted lesson all new writes go via EduHub.
    const start=body.indexOf('function syncLesson() {');
    const end=body.indexOf('function resumeLesson()',start);
    if (start<0 || end<=start) return html;
    body=body.slice(0,start)+`function syncLesson() {
      if (diskCopy!==null) return false;
      diskCopy='host';
      try { savedLesson=EduHub.savedState() || decodeLesson(localStorage.getItem(resumeKey)); } catch {}
      return false;
    }
    function saveLesson() {
      if (game && screen!=='home') savedLesson={schema:1,screen,game};
    }
    `+body.slice(end);
  }
  if (app.catalogId==='praca-klasowa-rozdzial-2') {
    // Its original store still owns XP, preferences and completed reports.
    // Keep an old active round until the host has successfully checkpointed it.
    body=body.replace('localStorage.setItem(KEY,JSON.stringify(state))',
      'EduHub.saveLesson();localStorage.setItem(KEY,JSON.stringify(EduHub.savedState()?{...state,active:null}:state))');
  }
  const helpers=[round,ended,controlState,restoreControl].map(f=>f.toString()).join('\n');
  const binding='\n;(()=>{'+helpers+'\n({'+adapter.bind.toString()+'}).bind();})();\n';
  if (adapter.privateScope) {
    const end=/\}\)\(\);?\s*$/.exec(body);
    if (!end) return html;
    body=body.slice(0,end.index)+binding+body.slice(end.index);
  } else body+=binding;
  return body+html.slice(last);
}
