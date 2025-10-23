/* Minimal Klondike Solitaire (Косынка) with touch-friendly UI */
(function(){
  'use strict';

  const startOverlay = document.getElementById('startOverlay');
  const endOverlay = document.getElementById('endOverlay');
  const endTitle = document.getElementById('endTitle');
  const endText = document.getElementById('endText');
  const restartBtn = document.getElementById('restartBtn');
  const startBtn = document.getElementById('startBtn');
  const newGameBtn = document.getElementById('newGameBtn');
  const surrenderBtn = document.getElementById('surrenderBtn');
  const toast = document.getElementById('toast');
  const motivation = document.getElementById('motivation');
  const winsInfo = document.getElementById('winsInfo');

  const stockEl = document.getElementById('stock');
  const wasteEl = document.getElementById('waste');
  const foundationsEl = document.getElementById('foundations');
  const tableauEl = document.getElementById('tableau');
  const rowTopEl = document.querySelector('.row-top');

  const SUITS = ['♠','♥','♦','♣'];
  const COLORS = { '♠':'black','♣':'black','♥':'red','♦':'red' };
  const RANKS = [1,2,3,4,5,6,7,8,9,10,11,12,13];
  const RANK_LABEL = {1:'A',11:'J',12:'Q',13:'K'};

  let state; // game state
  let moveCount = 0;
  let motivationTimer = null;

  function newDeck(){
    const deck=[];
    for(const s of SUITS){
      for(const r of RANKS){ deck.push({suit:s, rank:r, faceUp:false, id:`${s}${r}-${Math.random().toString(36).slice(2,7)}`}); }
    }
    // shuffle
    for(let i=deck.length-1;i>0;i--){
      const j=Math.floor(Math.random()* (i+1));
      [deck[i],deck[j]]=[deck[j],deck[i]];
    }
    return deck;
  }

  function setup(){
    // state structure
    state={
      stock:[],
      waste:[],
      foundations:[[],[],[],[]], // by suit index 0..3 in SUITS order
      tableau:[[],[],[],[],[],[],[]]
    };
    const deck=newDeck();
    // deal to tableau 1..7 with last faceUp
    for(let col=0;col<7;col++){
      for(let i=0;i<=col;i++){
        const card=deck.pop();
        card.faceUp = i===col; // last faced up
        state.tableau[col].push(card);
      }
    }
    // rest to stock
    state.stock=deck; // faceDown
    renderAll();
  }

  function renderAll(){
    renderPile(stockEl, state.stock, 'stock');
    renderPile(wasteEl, state.waste, 'waste');
    [...foundationsEl.children].forEach((el,idx)=>{
      renderPile(el, state.foundations[idx], 'foundation');
    });
    [...tableauEl.children].forEach((el,idx)=>{
      renderPile(el, state.tableau[idx], 'tableau');
    });
    // clear transient justPlaced flags after animation
    scheduleClearJustPlaced();
  }

  let clearPlacedTimer=null;
  function scheduleClearJustPlaced(){
    if(clearPlacedTimer) clearTimeout(clearPlacedTimer);
    clearPlacedTimer = setTimeout(()=>{
      state.tableau.forEach(col=>col.forEach(c=>{ if(c.justPlaced) c.justPlaced=false; }));
    }, 350);
  }

  function clearEl(el){ while(el.firstChild) el.removeChild(el.firstChild); }

  function cardLabel(card){
    const r = RANK_LABEL[card.rank] || card.rank;
    return `${r}${card.suit}`;
  }

  function makeCardEl(card){
    const el = document.createElement('div');
    el.className = 'card' + (card.faceUp? '' : ' face-down') + (COLORS[card.suit]==='red'?' red':'');
    if(card.justPlaced) el.classList.add('just-placed');
    el.dataset.id = card.id;
    const inner = document.createElement('div');
    inner.className = 'inner';
    const cornerTL = document.createElement('div');
    cornerTL.className = 'corner';
    const cornerBR = document.createElement('div');
    cornerBR.className = 'corner bottom';
    if(card.faceUp){
      cornerTL.textContent = cardLabel(card);
      cornerBR.textContent = cardLabel(card);
      inner.textContent = cardLabel(card);
    } else {
      inner.textContent = '';
    }
    el.appendChild(inner);
    el.appendChild(cornerTL);
    el.appendChild(cornerBR);
    return el;
  }

  function renderPile(container, cards, type){
    clearEl(container);
    container.classList.add('pile');
    const horizontalShift = 0;
    cards.forEach((card, index)=>{
      const el = makeCardEl(card);
      const x = 0;
      el.style.left = `calc(50% - var(--card-w)/2 + ${x}px)`;
      // Use CSS calc with variables to ensure proper pixel resolution
      if(type==='tableau'){
        el.style.top = `calc(var(--stack-shift) * ${index})`;
      } else if(type==='foundation'){
        el.style.top = `calc(var(--stack-shift-foundation) * ${index})`;
      } else if(type==='waste'){
        el.style.top = `calc(var(--stack-shift-waste) * ${index})`;
      } else {
        el.style.top = '0px';
      }
      el.style.zIndex = (100 + index).toString();
      // allow pointer events only for top face-up card on waste, foundation
      if(type==='waste'){
        if(index === cards.length-1 && card.faceUp){ enableDrag(el, {pile:type, index}); }
      } else if(type==='tableau'){
        if(card.faceUp){ enableDrag(el, {pile:type, index, col: [...tableauEl.children].indexOf(container) }); }
      }
      container.appendChild(el);
    });
  }

  function findCardById(id){
    // search all piles
    for(let c=0;c<7;c++){
      const col=state.tableau[c];
      for(let i=0;i<col.length;i++) if(col[i].id===id) return {from:'tableau', col:c, index:i, card:col[i]};
    }
    for(let i=0;i<state.waste.length;i++) if(state.waste[i].id===id) return {from:'waste', index:i, card:state.waste[i]};
    for(let f=0;f<4;f++){
      const pile=state.foundations[f];
      for(let i=0;i<pile.length;i++) if(pile[i].id===id) return {from:'foundation', f, index:i, card:pile[i]};
    }
    for(let i=0;i<state.stock.length;i++) if(state.stock[i].id===id) return {from:'stock', index:i, card:state.stock[i]};
    return null;
  }

  function canMoveToFoundation(card, fIndex){
    const suit = SUITS[fIndex];
    if(card.suit!==suit) return false;
    const pile = state.foundations[fIndex];
    const needRank = pile.length===0?1:(pile[pile.length-1].rank+1);
    return card.rank===needRank;
  }
  function canMoveToTableau(cards, colIndex){
    const card = cards[0]; // moving block head
    const dest = state.tableau[colIndex];
    if(dest.length===0){
      return card.rank===13; // only King on empty
    }
    const top = dest[dest.length-1];
    if(!top.faceUp) return false;
    const colorsOpposite = COLORS[top.suit]!==COLORS[card.suit];
    return colorsOpposite && (top.rank === card.rank+1);
  }

  function flipLastOfColumn(colIndex){
    const col = state.tableau[colIndex];
    if(col.length>0){
      const last = col[col.length-1];
      if(!last.faceUp){ last.faceUp=true; }
    }
  }

  function announceMove(){
    moveCount++;
    maybeMotivate(true);
    checkWin();
    renderAll();
  }

  function showToast(text){
    toast.textContent = text;
    toast.classList.add('show');
    setTimeout(()=>toast.classList.remove('show'), 1800);
  }

  function showBubble(text, duration=2200){
    motivation.textContent = text;
    positionMotivationCenter();
    motivation.classList.add('centered');
    motivation.classList.remove('hidden');
    setTimeout(()=>motivation.classList.add('hidden'), duration);
  }

  function showMotivation(){
    showBubble('Крихiтко моя, в тебе все вийде! Пишаюся тобою!', 2400);
  }

  function positionMotivationCenter(){
    const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    const scrollX = window.scrollX || document.documentElement.scrollLeft || 0;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const bubbleWidth = Math.min(320, vw - 32);
    motivation.style.width = bubbleWidth + 'px';
    // center horizontally, a bit lower than mid-screen
    const leftCenter = scrollX + vw/2;
    const topPos = scrollY + vh*0.55; // 55% of viewport height
    motivation.style.left = leftCenter + 'px';
    motivation.style.top = topPos + 'px';
    motivation.style.transform = 'translate(-50%, -50%)';
  }

  function scheduleMotivation(){
    if(motivationTimer) clearTimeout(motivationTimer);
    const next = 60000 + Math.floor(Math.random()*60000); // 60-120s
    motivationTimer = setTimeout(()=>{ showMotivation(); scheduleMotivation(); }, next);
  }
  function maybeMotivate(afterMove){
    if(afterMove){ showMotivation(); scheduleMotivation(); }
  }

  function checkWin(){
    const total = state.foundations.reduce((a,p)=>a+p.length,0);
    if(total===52){
      endTitle.textContent = 'Победа!';
      endText.textContent = 'Урааа! Ты просто нереальная красотка и моя молодчинка. Получишь энергетик';
      endOverlay.classList.add('visible');
      incrementWins();
      scheduleMotivation();
    }
  }

  function lose(){
    endTitle.textContent = 'Игра окончена';
    endText.textContent = 'Да и пошло оно все в жопу! Ты у меня королева!';
    endOverlay.classList.add('visible');
  }

  // interactions
  function onStockTap(){
    if(state.stock.length>0){
      const card = state.stock.pop();
      card.faceUp = true;
      state.waste.push(card);
      announceMove();
    } else {
      // recycle waste to stock
      if(state.waste.length>0){
        while(state.waste.length){
          const c = state.waste.pop(); c.faceUp=false; state.stock.push(c);
        }
        showToast('Перетасовали сброс');
        renderAll();
      } else {
        // no stock and no waste: if no moves, consider lose; we let user surrender
        showToast('Ходов нет? Можно сдаться.');
      }
    }
  }

  stockEl.addEventListener('click', onStockTap);
  stockEl.addEventListener('touchend', (e)=>{ e.preventDefault(); onStockTap(); }, {passive:false});

  // double tap to auto-move to foundation if possible
  document.addEventListener('dblclick', (e)=>{
    const cardEl = e.target.closest('.card');
    if(!cardEl) return;
    const info = findCardById(cardEl.dataset.id);
    if(!info) return;
    const card = info.card;
    if(!card.faceUp) return;
    for(let f=0; f<4; f++){
      if(canMoveToFoundation(card, f)){
        // remove
        if(info.from==='waste') state.waste.pop();
        else if(info.from==='tableau') state.tableau[info.col].splice(info.index);
        else return;
        state.foundations[f].push(card);
        if(info.from==='tableau') flipLastOfColumn(info.col);
        announceMove();
        return;
      }
    }
  });

  // Drag & drop with Pointer Events
  let dragState = null;

  function enableDrag(cardEl, meta){
    cardEl.addEventListener('pointerdown', (e)=>{
      const id = cardEl.dataset.id;
      const info = findCardById(id);
      if(!info) return;
      if(info.from==='tableau' && info.card.faceUp){
        const col = state.tableau[info.col];
        const moving = col.slice(info.index); // moving stack
        // validate internal ordering for moving stack
        for(let i=0;i<moving.length-1;i++){
          const a=moving[i], b=moving[i+1];
          if(!(COLORS[a.suit]!==COLORS[b.suit] && a.rank===b.rank+1)){ return; }
        }
        startDrag(e, cardEl, moving, {from:'tableau', col:info.col});
      } else if(info.from==='waste'){
        startDrag(e, cardEl, [info.card], {from:'waste'});
      }
    });
  }

  function startDrag(e, handleEl, cards, from){
    e.preventDefault();
    handleEl.setPointerCapture(e.pointerId);
    const startX = e.clientX, startY = e.clientY;
    const rect = handleEl.getBoundingClientRect();
    const dx = startX - rect.left, dy = startY - rect.top;
    const ghostEls = buildGhost(cards, handleEl);
    dragState = {cards, from, dx, dy, ghostEls};
    document.addEventListener('pointermove', onDragMove);
    document.addEventListener('pointerup', onDragEnd, {once:true});
  }

  function buildGhost(cards, baseEl){
    const ghosts=[];
    const shift = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--stack-shift'));
    cards.forEach((card, i)=>{
      const el = makeCardEl(card);
      el.classList.add('dragging');
      el.style.position='fixed';
      el.style.left='-1000px';
      el.style.top='-1000px';
      el.style.pointerEvents='none';
      el.style.transform=`translate3d(0,${i*shift}px,0)`;
      document.body.appendChild(el);
      ghosts.push(el);
    });
    return ghosts;
  }

  function onDragMove(e){
    if(!dragState) return;
    const x = e.clientX - dragState.dx;
    const y = e.clientY - dragState.dy;
    dragState.ghostEls.forEach((el,i)=>{
      el.style.left = x+'px';
      el.style.top = y+'px';
    });
  }
  function cleanupGhost(){
    if(!dragState) return;
    dragState.ghostEls.forEach(el=>el.remove());
  }

  function pickDropTarget(x,y){
    const el = document.elementFromPoint(x,y);
    if(!el) return null;
    const pile = el.closest('.pile');
    if(!pile) return null;
    if(pile.id==='waste' || pile.id==='stock') return null;
    if(pile.classList.contains('foundation')){
      const fIndex = [...foundationsEl.children].indexOf(pile);
      return {type:'foundation', index:fIndex};
    }
    if(pile.classList.contains('column')){
      const cIndex = [...tableauEl.children].indexOf(pile);
      return {type:'tableau', index:cIndex};
    }
    return null;
  }

  function onDragEnd(e){
    const x = e.clientX, y = e.clientY;
    const target = pickDropTarget(x,y);
    const moving = dragState.cards;
    const from = dragState.from;
    cleanupGhost();
    dragState=null;

    if(!target){ renderAll(); return; }

    if(target.type==='foundation' && moving.length===1){
      const card = moving[0];
      for(let f=0; f<4; f++){
        if(target.index===f && canMoveToFoundation(card, f)){
          // remove from origin
          if(from.from==='waste') state.waste.pop();
          else if(from.from==='tableau') state.tableau[from.col].splice(state.tableau[from.col].length - moving.length);
          state.foundations[f].push(card);
          if(from.from==='tableau') flipLastOfColumn(from.col);
          announceMove();
          return;
        }
      }
    }

    if(target.type==='tableau'){
      if(canMoveToTableau(moving, target.index)){
        // remove from origin
        if(from.from==='waste') state.waste.pop();
        else if(from.from==='tableau') state.tableau[from.col].splice(state.tableau[from.col].length - moving.length);
        // add to dest
        moving.forEach(c=>c.justPlaced=true);
        state.tableau[target.index].push(...moving);
        if(from.from==='tableau') flipLastOfColumn(from.col);
        announceMove();
        return;
      }
    }

    // not placed
    renderAll();
  }

  // Start / End controls
  function startGame(){
    startOverlay.classList.remove('visible');
    showBubble('Давай булочка ты все сможешь! Убей их всех!', 2600);
    setup();
    moveCount=0;
    scheduleMotivation();
  }

  function restart(){ endOverlay.classList.remove('visible'); startGame(); }

  startBtn.addEventListener('click', startGame);
  restartBtn.addEventListener('click', restart);
  newGameBtn.addEventListener('click', startGame);
  surrenderBtn.addEventListener('click', ()=>{ lose(); });

  // Resize re-render to keep positions neat (not strictly required)
  window.addEventListener('resize', ()=>{ renderAll(); positionMotivationCenter(); });
  window.addEventListener('scroll', ()=>{
    if(!motivation.classList.contains('hidden')) positionMotivationCenter();
  }, {passive:true});

  // Accessibility: keyboard support for stock
  stockEl.addEventListener('keydown', (e)=>{ if(e.key==='Enter' || e.key===' '){ onStockTap(); }});

  // Wins persistence
  function getWins(){
    const n = parseInt(localStorage.getItem('winsCount')||'0',10);
    return isNaN(n)?0:n;
  }
  function setWins(n){ localStorage.setItem('winsCount', String(n)); }
  function incrementWins(){ setWins(getWins()+1); updateWinsInfo(); }
  function updateWinsInfo(){
    if(!winsInfo) return;
    const n = getWins();
    winsInfo.textContent = `Ах какая ты у меня умничка — выиграно партий: ${n}`;
  }

  // Initialize wins text on load
  updateWinsInfo();

})();
