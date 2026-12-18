'use strict';
const $ = selector => document.querySelector(selector);
const form = $('#gifts');
const district = $('#district');
const day = $('#day');
const card = $('#note-check');
const note = $('#note');
const result = $('#result');
const message = $('#message');
const itemList = $('#items');
const shortDate = new Intl.DateTimeFormat('ru-RU', {day:'numeric', month:'long', timeZone:'UTC'});
const longDate = new Intl.DateTimeFormat('ru-RU', {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'});
const localDate = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Moscow'});
const price = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0₽';
const prefersStill = matchMedia('(prefers-reduced-motion: reduce)');
const mobile = matchMedia('(max-width:760px)');

// Суммы для демонстрации. Порог бесплатной доставки взят из описания сообщества.
const units = {jar:650, box:1500};
const products = [...document.querySelectorAll('[data-item]')].map(el => ({
  el, name: el.querySelector('h3').textContent, unit: units[el.dataset.item],
  count: Number(el.querySelector('.count').textContent)
}));
const freeFrom = 2000;
const nearby = new Set(['Калининский', 'Выборгский']);
function estimate() {
  const chosen = products.filter(p => p.count);
  const sum = chosen.reduce((s,p) => s + p.count * p.unit, 0);
  const close = nearby.has(district.value);
  const fee = !sum ? 0 : close ? (sum >= freeFrom ? 0 : 300) : 500;
  return {chosen, sum, close, fee, total:sum + fee};
}
function receiptRow(title, cost) {
  const row = document.createElement('p');
  const label = document.createElement('span');
  label.textContent = title;
  row.append(label);
  if (cost) {
    const value = document.createElement('strong');
    value.textContent = cost;
    row.append(value);
  }
  itemList.append(row);
}
function refresh() {
  const {chosen,sum,close,fee,total} = estimate();
  for (const {el,count,unit} of products) {
    el.classList.toggle('picked', count > 0);
    el.querySelector('.count').textContent = count;
    el.querySelector('.cost').textContent = price(unit);
    el.querySelector('[data-step="-1"]').disabled = !count;
    el.querySelector('[data-step="1"]').disabled = count >= 99;
  }
  itemList.replaceChildren();
  if (!sum) receiptRow('Добавьте баночку или бокс');
  for (const item of chosen) receiptRow(item.name + ' × ' + item.count, price(item.count*item.unit));
  if (card.checked && sum) receiptRow('Открытка', 'Бесплатно');
  $('#note-box').hidden = !card.checked;
  note.disabled = !card.checked;
  $('#fee').textContent = sum && !fee ? 'Бесплатно' : price(fee);
  $('#where').textContent = district.value + ' район';
  $('#when').textContent = day.valueAsDate && day.validity.valid ? shortDate.format(day.valueAsDate) : 'Выбрать дату';
  for (const option of document.querySelectorAll('.dates button')) {
    option.setAttribute('aria-pressed',String(day.value === option.value));
  }
  $('#threshold').hidden = !sum;
  $('#threshold').textContent = !close ? 'Доставка указана для примера. Точную цену уточним по адресу.' :
    fee ? 'До бесплатной доставки ещё ' + price(freeFrom - sum) : 'Заказ от ' + price(freeFrom) + '. Доставим бесплатно!';
  $('#prepare').disabled = !sum;
  $('#total').textContent = $('#mini-total').textContent = price(total);
}
for (const product of products) {
  for (const button of product.el.querySelectorAll('[data-step]')) {
    button.addEventListener('click', () => {
      product.count = Math.min(99,Math.max(0, product.count + Number(button.dataset.step)));
      refresh();
      if (!prefersStill.matches) {
        const feedback = [{transform:'scale(1)'},{transform:'scale(1.05)'},{transform:'scale(1)'}];
        $('#total').animate(feedback,230);
        $('#mini-total').animate(feedback,230);
      }
    });
  }
}
function setToday() {
  const today = localDate.format(new Date());
  if (day.min === today) return;
  day.min = today;
  const choices = $('.dates');
  choices.replaceChildren();
  const date = new Date(today + 'T00:00:00Z');
  for (let i=0; i<3; i++) {
    date.setUTCDate(date.getUTCDate()+1);
    const option = document.createElement('button');
    option.type = 'button';
    option.value = date.toISOString().slice(0,10);
    option.textContent = shortDate.format(date);
    option.addEventListener('click', () => {
      day.value = option.value;
      refresh();
    });
    choices.append(option);
  }
}
setToday();
day.addEventListener('focus',setToday);
day.addEventListener('input',refresh);
district.addEventListener('change',refresh);
card.addEventListener('change', () => {
  refresh();
  if (card.checked) note.focus();
});
note.addEventListener('input', () => {$('#length').textContent = note.value.length + ' / 120'});
$('#when').addEventListener('click', e => {
  e.preventDefault();
  day.scrollIntoView({block:'center'});
  day.focus({preventScroll:true});
});
window.addEventListener('pageshow', () => {setToday();refresh()});
refresh();

form.addEventListener('submit', event => {
  event.preventDefault();
  setToday();
  const {chosen} = estimate();
  if (!chosen.length || !form.reportValidity()) return;
  const lines = [
    'Здравствуйте! Хочу заказать грибочки на ' + longDate.format(day.valueAsDate),
    ...chosen.map(p => p.name + ' - ' + p.count + ' шт.')
  ];
  if (card.checked) lines.push(note.value.trim() ? 'Текст для открытки - "' + note.value.trim() + '"' : 'Добавьте, пожалуйста, пустую открытку.');
  lines.push('Доставка в ' + district.value + ' район.',
    'Подскажите, получится к этой дате? Сколько будет стоить вместе с доставкой?');
  message.value = lines.join('\n');
  $('#copied').textContent = '';
  result.showModal();
});
$('#copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(message.value);
    $('#copied').textContent = 'Скопировано. Теперь можно открыть ВК.';
  } catch {
    message.focus();
    message.select();
    $('#copied').textContent = 'Текст выделен. Выберите «Копировать» на устройстве.';
  }
});
for (const button of document.querySelectorAll('[data-zoom]')) {
  button.addEventListener('click', () => {
    const img = $('#photo-large');
    img.src = button.dataset.zoom === 'hero' ? 'assets/img/og.jpg' : button.querySelector('img').src;
    img.alt = button.querySelector('img').alt;
    $('#photo-dialog').showModal();
  });
}
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}
const menu = $('#mobile-nav');
const menuBtn = $('.menu-btn');
function toggleMenu(open) {
  menu.hidden = !open;
  menuBtn.setAttribute('aria-expanded', String(open));
}
menuBtn.addEventListener('click', () => toggleMenu(menu.hidden));
document.addEventListener('click', e => {
  if (!menu.hidden && !menuBtn.contains(e.target)) toggleMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !menu.hidden) {toggleMenu(false);menuBtn.focus()}
});
const mini = $('.mbar');
let inForm = false;
let nearReceipt = false;
function miniState() {
  const visible = mobile.matches && inForm && !nearReceipt;
  mini.classList.toggle('on',visible);
  mini.inert = !visible;
}
new IntersectionObserver(entries => {
  inForm = entries[0].isIntersecting;
  miniState();
},{rootMargin:'0px 0px -38%'}).observe($('.choices'));
new IntersectionObserver(entries => {
  nearReceipt = entries[0].isIntersecting;
  miniState();
},{rootMargin:'0px 0px -72px'}).observe($('.total'));
mobile.addEventListener('change', () => {toggleMenu(false);miniState()});
