import {menu, categories} from './assets/menu.js';
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const svg = name => '<svg class="i" aria-hidden="true"><use href="assets/icons.svg?v=2#i-'+name+'"></use></svg>';
const photo = id => isGift(id) ? 'assets/img/'+id+'.webp' : 'assets/food/'+id+'.webp';
const isGift = id => id === 'jar' || id === 'box';
const item = id => menu.find(p => p.id === id);
const money = amount => amount == null ? 'По запросу' : String(amount).replace(/\B(?=(\d{3})+(?!\d))/g,'\u00a0')+'\u00a0₽';
const storageKey = 'eda-taki-da:menu-v2';
const clean = str => str.toLowerCase().replaceAll('ё','е').replace(/[^а-яa-z0-9]+/g,' ').trim();
const searchStem = word => word.length<5 ? word : word.replace(/(ами|ями|ыми|ими|ом|ем|ой|ей|ью|ая|ые|ый|ий|ое|ах|ам|а|и|ы|у|я|е)$/,'');
const byId = new Map();
for (const p of menu) {
  p.variants.forEach((v,i) => {v.key=p.id+'-'+i; byId.set(v.key,{...v,product:p})});
  p.search = clean([p.title,p.aliases,p.cat,p.desc,...p.variants.map(v=>v.label)].join(' '));
}
const likes = new Set();
const counts = new Map();
const district = $('#district');
const day = $('#day');
const cart = $('#cart');
const holiday = $('#holiday');
const mainList = $('#products');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let category = 'Все', text = '', favorites = false, limit = 12;
let note = '', signed = false, checkout = false;

// Only product/portion IDs, counts, district and favorites persist in this browser.
try {
  const saved = JSON.parse(localStorage.getItem(storageKey)) || {};
  if (Array.isArray(saved.likes)) for (const id of saved.likes) if (item(id)) likes.add(id);
  for (const [key,n] of Object.entries(saved.cart||{})) {
    if (byId.has(key) && Number.isInteger(n) && n>0 && n<=99) counts.set(key,n);
  }
  if ([...district.options].some(o=>o.value===saved.zone)) district.value=saved.zone;
} catch {}
function save() {
  try {localStorage.setItem(storageKey,JSON.stringify({cart:Object.fromEntries(counts),likes:[...likes],zone:district.value}))} catch {}
}
function cartRows() {
  return [...counts].map(([key,n])=>({...byId.get(key),n}));
}
function pieces(p) {
  return p.variants.reduce((total,v)=>total+(counts.get(v.key)||0),0);
}
function zoneFree(zone) {
  return ['Калининский','Выборгский'].includes(zone);
}
function calculate(zone=district.value) {
  const rows = cartRows();
  const sum = rows.reduce((s,r)=>s+r.n*(r.price??0),0);
  const unknown = rows.filter(r=>r.price===null).length;
  const n = rows.reduce((s,r)=>s+r.n,0);
  const delivery = !n ? 0 : zoneFree(zone) ? (sum>=2000?0:300) : 500;
  return {sum,delivery,n,unknown,total:sum+delivery,rows};
}
function sync() {
  $('.city span').textContent=district.value==='Калининский'?'Санкт-Петербург':district.value+' район';
  if (!pieces(item('jar'))&&!pieces(item('box'))) {note='';signed=false}
  const {n,unknown,sum}=calculate();
  $$('[data-number]').forEach(el=>el.textContent=n);
  $('.mobile-cart').hidden = !n;
  $('#mobile-total').textContent = unknown ? (sum?'от '+money(sum):'По запросу') : money(sum);
  $('.cart-button').setAttribute('aria-label','Корзина, товаров '+n);
  $('#live').textContent = n ? 'В корзине '+n+'. '+$('#mobile-total').textContent : 'Корзина пуста';
  for (const el of $$('.buy')) refreshBuy(el);
  save();
}
function update(key,n) {
  if (!byId.has(key)) return;
  if (n>0) counts.set(key,Math.min(n,99));
  else counts.delete(key);
}
function pulse() {
  if (!reduced.matches) for(const el of $$('[data-number]')) el.animate([{transform:'scale(1)'},{transform:'scale(1.3)'},{transform:'scale(1)'}],{duration:280});
}
function counter(type,key,n,label,min=0,max=99) {
  return `<div class="steps" role="group" aria-label="${label}">
    <button type="button" data-${type}="${key}" data-step="-1" aria-label="Уменьшить количество. ${label}" ${n<=min?'disabled':''}>${svg('minus')}</button>
    <b>${n}</b>
    <button type="button" data-${type}="${key}" data-step="1" aria-label="Увеличить количество. ${label}" ${n>=max?'disabled':''}>${svg('plus')}</button>
  </div>`;
}
function refreshBuy(el) {
  const p=item(el.dataset.product), n=pieces(p);
  const cheapest = p.variants.reduce((a,b)=>a.price<=b.price?a:b);
  const price = (p.variants.length>1 ? 'от ' : '')+money(cheapest.price);
  const multiple=p.variants.length>1;
  const key=p.variants[0].key;
  const control = n && !multiple ? counter('adjust',key,n,p.title)
    : `<button type="button" data-${multiple?'view':'adjust'}="${multiple?p.id:key}" data-step="1" aria-label="${multiple?'Выбрать вариант':'Добавить в корзину'}. ${p.title}" class="plus">${n?'<b>'+n+'</b>':''}${svg('plus')}</button>`;
  el.innerHTML = `<strong>${price}</strong>${control}`;
}
function portionSummary(p) {
  const options=p.variants;
  if(options.length===1)return options[0].price===null?'Наличие уточним':options[0].label;
  const weights=[...new Set(options.map(v=>v.label.split(' · ').at(-1)))];
  if(weights.length===1)return options.length+(options.length===3?' начинки':' начинок')+' · '+weights[0];
  const unit=weights[0].split(' ').at(-1);
  if(weights.every(w=>w.endsWith(' '+unit)))return weights.map(w=>w.split(' ')[0]).join(' / ')+'\u00a0'+unit;
  return weights.map(w=>w.replace(' ','\u00a0')).join(' / ');
}
function dish(p,index) {
  const like=likes.has(p.id);
  const size=portionSummary(p);
  return `<article class="dish">
    <button type="button" class="view" data-view="${p.id}" aria-label="Подробнее. ${p.title}">
      <img src="${photo(p.id)}" alt="" width="378" height="250" loading="${index<4?'eager':'lazy'}">
    </button>
    <button type="button" class="like round" aria-label="В избранное. ${p.title}" data-like="${p.id}" aria-pressed="${like}">${svg('heart')}${svg('heart-fill')}</button>
    <div class="dish-text">
      <h3><button data-view="${p.id}" type="button">${p.title}</button></h3>
      <p>${size}</p>
      <div class="buy" data-product="${p.id}"></div>
    </div>
  </article>`;
}
const filters = $('.filters');
filters.innerHTML=['Все',...categories].map(c=>`<button data-cat="${c}" aria-pressed="false">${c==='К Новому году'?svg('gift'):''}${c}</button>`).join('');
function scrollButtons() {
  $('.scroll.left').hidden = filters.scrollLeft<5;
  $('.scroll.right').hidden = filters.scrollWidth-filters.clientWidth-filters.scrollLeft<5;
}
filters.addEventListener('scroll',scrollButtons,{passive:true});
new ResizeObserver(scrollButtons).observe(filters);
document.fonts.ready.then(scrollButtons);
for (const b of $$('.scroll')) b.onclick=()=>filters.scrollBy({left:(b.classList.contains('right')?1:-1)*filters.clientWidth*.68,behavior:reduced.matches?'auto':'smooth'});
function renderMenu() {
  for (const b of $$('[data-cat]')) b.setAttribute('aria-pressed',String(b.dataset.cat===category));
  $('#favorites').setAttribute('aria-pressed',String(favorites));
  const terms=clean(text).split(' ').map(searchStem);
  const found=menu.filter(p=>(category==='Все'||p.cat===category)&&(!favorites||likes.has(p.id))&&terms.every(word=>p.search.includes(word)));
  const showAll=text||category!=='Все'||favorites;
  const display=showAll?found:found.slice(0,limit);
  mainList.innerHTML=display.map(dish).join('');
  for (const el of $$('.buy')) refreshBuy(el);
  $('.more').hidden=found.length<=display.length;
  $('#no-results').hidden=!!found.length;
  const emptyLikes=favorites&&!likes.size;
  $('#no-results h3').textContent=emptyLikes?'Здесь будут любимые блюда':'Блюд не нашли';
  $('#no-results p').textContent=emptyLikes?'Нажмите на сердечко в карточке блюда.':'Измените запрос или выберите другую категорию.';
  $('#status').textContent='Найдено блюд: '+found.length;
}
function showMenu() {
  $('#menu').scrollIntoView({block:'start'});
}
function resetFilters() {
  category='Все';text='';$('#search').value='';favorites=false;limit=12;
  filters.scrollLeft=0;
}
$('#reset').onclick=()=>{resetFilters();renderMenu();showMenu()};
$('#favorites').onclick=()=>{
  const flag=!favorites;
  resetFilters();favorites=flag;renderMenu();showMenu();
};
$('.more').onclick=()=>{
  const was=limit;
  limit+=12;renderMenu();
  mainList.children[was]?.querySelector('.view').focus({preventScroll:true});
};
$('#search').oninput=e=>{
  text=e.target.value;category='Все';filters.scrollLeft=0;limit=12;renderMenu();
};
$('#search').onkeydown=e=>{if(e.key==='Enter'){e.target.blur();showMenu()}};
filters.onclick=e=>{
  const b=e.target.closest('[data-cat]');
  if (!b) return;
  category=b.dataset.cat;favorites=false;text='';$('#search').value='';limit=12;
  renderMenu();
  filters.scrollTo({left:b.offsetLeft-(filters.clientWidth-b.offsetWidth)/2,behavior:reduced.matches?'auto':'smooth'});
  showMenu();
};
function restoreButton(parent,attr,key,step) {
  const b=parent.querySelector('['+attr+'="'+key+'"][data-step="'+step+'"]:not(:disabled)')||parent.querySelector('['+attr+'="'+key+'"]:not(:disabled)');
  b?.focus({preventScroll:true});
}
mainList.onclick=e=>{
  const b=e.target.closest('button');
  if (!b) return;
  const {like,view,adjust,step}=b.dataset;
  if(like) {
    if(likes.has(like))likes.delete(like);else likes.add(like);
    b.setAttribute('aria-pressed',String(likes.has(like)));
    if(favorites) renderMenu();
    save();
  }
  if(view) openDish(item(view));
  if(adjust){
    update(adjust,(counts.get(adjust)||0)+Number(step));
    sync();pulse();restoreButton(mainList,'data-adjust',adjust,step);
  }
};
let current,variant,amount;
function openDish(p) {
  current=p;variant=0;amount=1;
  if(text && p.variants.length>1) {
    const terms=clean(text).split(' ').map(searchStem).filter(word=>word.length>1);
    const scores=p.variants.map(v=>terms.filter(word=>clean(v.label).includes(word)).length);
    variant=scores.indexOf(Math.max(...scores));
  }
  $('#detail-image').src=photo(p.id);
  $('#product-name').textContent=p.title;
  $('#description').textContent=p.desc||p.cat;
  $('#variants').innerHTML=p.variants.map((v,i)=>`<button data-option="${i}"><span>${v.label}</span><b>${money(v.price)}</b></button>`).join('');
  refreshDish();
  $('#product').showModal();
  $('#product').scrollTop=0;
  $('#variants').scrollTop=0;
  if(variant)$('#variants [aria-pressed=true]').scrollIntoView({block:'nearest',behavior:'instant'});
}
function refreshDish() {
  const v=current.variants[variant];
  const max=99-(counts.get(v.key)||0);
  amount=Math.min(Math.max(1,amount),max);
  for(const b of $$('[data-option]')) b.setAttribute('aria-pressed',String(+b.dataset.option===variant));
  $('#quantity').innerHTML=counter('amount','portion',amount,current.title,1,max);
  $('#add').disabled=!max;
  $('#add').textContent=max?'В корзину'+(v.price?' · '+money(amount*v.price):''):'В корзине 99 шт.';
}
$('#variants').onclick=e=>{
  const b=e.target.closest('[data-option]');if(!b)return;
  variant=Number(b.dataset.option);refreshDish();
};
$('#quantity').onclick=e=>{
  const b=e.target.closest('[data-amount]');if(!b)return;
  amount+=Number(b.dataset.step);refreshDish();
  restoreButton($('#quantity'),'data-amount','portion',b.dataset.step);
};
$('#add').onclick=()=>{
  const v=current.variants[variant];update(v.key,(counts.get(v.key)||0)+amount);
  $('#product').close();sync();pulse();
};
let giftCounts = {};
function showGifts(){
  giftCounts={jar:pieces(item('jar')),box:pieces(item('box'))};
  if(!giftCounts.jar&&!giftCounts.box)giftCounts.box=1;
  $('#gift-check').checked=signed;
  $('#gift-note').value=note;
  renderGift();
  holiday.showModal();holiday.scrollTop=0;
}
function renderGift(){
  const n=giftCounts.box+giftCounts.jar;
  let cost=0;
  $('#gift-list').innerHTML=Object.entries(giftCounts).map(([id,count])=>{
    const p=item(id),unit=p.variants[0].price;
    cost+=count*unit;
    return `<div class="gift-line"><img src="${photo(id)}" alt=""><div><b>${id==='jar'?'Баночка':'Бокс из двух банок'}</b><span>${money(unit)}</span></div>${counter('gift-count',id,count,p.title)}</div>`;
  }).join('');
  $('#gift-check').disabled=!n;
  $('#gift-note').hidden=!n||!$('#gift-check').checked;
  const editing=pieces(item('box'))+pieces(item('jar'))>0;
  $('#gift-apply').disabled=!n&&!editing;
  $('#gift-apply').textContent=!n&&editing?'Убрать подарки':(editing?'Обновить корзину':'В корзину')+' · '+money(cost);
}
$('#gift-list').onclick=e=>{
  const b=e.target.closest('[data-gift-count]');if(!b)return;
  giftCounts[b.dataset.giftCount]+=Number(b.dataset.step);renderGift();
  restoreButton($('#gift-list'),'data-gift-count',b.dataset.giftCount,b.dataset.step);
};
$('#gift-check').onchange=()=>{
  renderGift();if(!$('#gift-note').hidden)$('#gift-note').focus();
};
$('#gift-apply').onclick=()=>{
  for (const [id,n] of Object.entries(giftCounts))update(id+'-0',n);
  signed=$('#gift-check').checked;
  note=signed?$('#gift-note').value:'';
  holiday.close();sync();openCart();
};
for(const b of $$('[data-gift]')) b.addEventListener('click',showGifts);
function giftLink(){
  if(location.hash!=='#gifts')return;
  history.replaceState(null,'',location.pathname+location.search);
  if(!document.querySelector('dialog[open]'))showGifts();
}
window.addEventListener('hashchange',giftLink);
function deliveryText(zone,sum) {
  if(!zoneFree(zone))return 'Доставка примерно '+money(500)+'. Уточним цену по адресу.';
  if(sum>=2000)return 'Доставка бесплатно. Вы набрали блюда на сумму от 2 000 ₽.';
  return sum ? 'До бесплатной доставки ещё '+money(2000-sum)+'.' : 'От 2 000 ₽ бесплатно, до этой суммы примерно 300 ₽.';
}
const area=$('#area .district');
function areaNote() {
  $('#area-note').textContent=deliveryText(area.value,calculate().sum);
}
for (const b of $$('[data-location]')) b.onclick=()=>{
  area.value=district.value;areaNote();$('#area').showModal();
};
area.onchange=areaNote;
$('#set-area').onclick=()=>{
  district.value=area.value;sync();$('#area').close();
};
district.onchange=()=>{sync();renderCart()};
function openCart() {
  checkout=false;
  renderCart();
  cart.showModal();
  $('.scrollable').scrollTop=0;
}
function renderCart() {
  const {n,rows,sum,unknown,total,delivery}=calculate();
  if(!n) checkout=false;
  $('#cart-title').textContent=checkout?'Оформление':'Корзина';
  $('#cart-empty').hidden=!!n;
  $('#order').hidden=!n;
  $('#basket').hidden=checkout;
  $('#checkout').hidden=!checkout;
  $('#back').hidden=!checkout;
  day.disabled=!checkout;
  $('#next').textContent=checkout?'Подготовить текст для ВК':'Оформить заказ';
  if(!n)return;
  $('#count').textContent='Всего товаров: '+n;
  $('#cart-items').innerHTML=rows.map(({product:p,key,label,n,price})=>
    `<div class="line"><img src="${photo(p.id)}" alt="">
       <div class="line-body"><b>${p.title}</b><span>${label}</span>
       <div>${counter('line',key,n,p.title+' '+label)}<strong>${money(price==null?null:price*n)}</strong></div></div>
       <button type="button" class="remove" data-remove="${key}" aria-label="Убрать из корзины. ${p.title} ${label}">${svg('x')}</button>
    </div>`).join('');
  $('#review-items').innerHTML=rows.map(r=>`<p>${r.product.title} · ${r.label} × ${r.n}</p>`).join('')+(signed?'<p>Открытка</p>':'');
  $('#cart-card').hidden=!rows.some(r=>isGift(r.product.id));
  $('#card-check').checked=signed;
  $('#card-note').hidden=!signed;
  $('#card-note').value=note;
  $('#subtotal').textContent=unknown&&!sum?'По запросу':money(sum);
  $('#shipping-fee').textContent=delivery?money(delivery):'Бесплатно';
  $('#threshold').textContent=deliveryText(district.value,sum);
  $('#unknown').hidden=!unknown;
  $('#unknown').textContent='Уточним цены отдельно: '+rows.filter(r=>r.price===null).map(r=>r.product.title).join(', ')+'.';
  $('#total-title').textContent=unknown?'Без блюд по запросу':'Итого';
  $('#total').textContent=unknown&&!sum?'Уточним':money(total);
}
for (const b of $$('[data-cart]')) b.onclick=openCart;
$('#cart-items').onclick=e=>{
  const b=e.target.closest('button');
  if(!b)return;
  const {line,step,remove}=b.dataset;
  if(remove)update(remove,0);
  if(line)update(line,counts.get(line)+Number(step));
  sync();renderCart();
  if(line&&counts.has(line))restoreButton($('#cart-items'),'data-line',line,step);
  else if(!counts.size)$('#cart-empty a').focus();
  else $('#cart-items button')?.focus({preventScroll:true});
};
$('#clear').onclick=()=>{counts.clear();sync();renderCart();$('#cart-empty a').focus()};
$('#card-check').onchange=e=>{
  signed=e.target.checked;$('#card-note').hidden=!signed;
  if(signed)$('#card-note').focus();
};
$('#card-note').oninput=e=>{note=e.target.value};
$('#continue').onclick=()=>{cart.close();showMenu()};
$('#back').onclick=()=>{checkout=false;renderCart();$('.scrollable').scrollTop=0};
const todayInSpb=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow'});
const shortDate=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',timeZone:'UTC'});
const fullDate=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
function updateDates(){
  const today=todayInSpb.format(new Date());
  day.min=today;
  if(!day.value||day.value<today) day.value=today;
  const date=new Date(today+'T00:00:00Z');
  $('#dates').replaceChildren();
  for(let i=0;i<3;i++){
    const choice=document.createElement('button');
    choice.type='button';choice.value=date.toISOString().slice(0,10);
    choice.textContent=i===0?'Сегодня':i===1?'Завтра':shortDate.format(date);
    choice.onclick=()=>{day.value=choice.value;highlightDate()};
    $('#dates').append(choice);
    date.setUTCDate(date.getUTCDate()+1);
  }
  highlightDate();
}
function highlightDate() {
  for(const b of $$('#dates button')) b.setAttribute('aria-pressed',String(day.value===b.value));
}
day.oninput=highlightDate;
$('#order').onsubmit=e=>{
  e.preventDefault();
  if(!counts.size)return;
  if(!checkout) {
    checkout=true;updateDates();renderCart();$('.scrollable').scrollTop=0;
    $('#back').focus({preventScroll:true});return;
  }
  day.min=todayInSpb.format(new Date());
  if(!day.reportValidity())return;
  const lines=[
    'Здравствуйте! Хочу заказать на '+fullDate.format(day.valueAsDate),
    ...cartRows().map(r=>r.product.title+(r.price==null?'':' ('+r.label+')')+' - '+r.n+' шт.')
  ];
  if(signed)lines.push(note.trim()?'На открытке прошу написать "'+note.trim()+'"':'Добавьте, пожалуйста, пустую открытку.');
  const address=$('#address').value.trim(), time=$('#time').value, comment=$('#comments').value.trim();
  lines.push('Доставка в '+district.value+' район'+(address?', '+address:'')+'.');
  if($('#time').selectedIndex)lines.push('Удобное время - '+time.toLowerCase()+'.');
  if(comment) lines.push(comment);
  lines.push('Подскажите, все есть в наличии? Сколько будет стоить с доставкой?');
  $('#message').value=lines.join('\n');
  $('#copied').textContent='';
  $('#result').showModal();
};
$('#copy').onclick=async()=>{
  const msg=$('#message');
  try {
    await navigator.clipboard.writeText(msg.value);
    $('#copied').textContent='Скопировано. Теперь можно открыть ВК.';
  } catch {
    msg.focus();msg.select();
    $('#copied').textContent='Выделили текст. Скопируйте его с помощью меню устройства.';
  }
};
for (const dialog of $$('dialog')) {
  for (const btn of dialog.querySelectorAll('[data-close]')) btn.onclick=()=>dialog.close();
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog)return;
    const rect=dialog.getBoundingClientRect();
    if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();
  });
}
const navigation=$('#mobile-nav'), menuBtn=$('.menu-btn');
function toggleMenu(open) {
  navigation.hidden=!open;
  menuBtn.setAttribute('aria-expanded',String(open));
}
menuBtn.addEventListener('click',()=>toggleMenu(navigation.hidden));
document.addEventListener('click',e=>{if(!navigation.hidden&&!menuBtn.contains(e.target))toggleMenu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!navigation.hidden){toggleMenu(false);menuBtn.focus()}});
matchMedia('(max-width:760px)').addEventListener('change',()=>toggleMenu(false));
renderMenu();
sync();
giftLink();
