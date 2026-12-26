/** Flat walnut-outlined icons on a 24 grid. */
const w = 'stroke="#2B1D14" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"';
const I: Record<string, string> = {
  coin: `<circle cx="12" cy="12" r="9" fill="#FFB627" ${w}/><path d="M8.5 13.5c1 2 5.500 2.200 6.500-.2S9.500 11 9.800 9s4-2 5.200-.4" fill="none" ${w}/>`,
  gem: `<path d="M7 4h10l4 6-9 11L3 10z" fill="#1FA7A0" ${w}/><path d="M3 10h18M9 10l3 11 3-11-3-6z" fill="#7FE0D6" ${w}/>`,
  cake: `<path d="M4 12h16v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill="#FFF1D0" ${w}/><path d="M4 12c0-3 2-4 8-4s8 1 8 4c0 2-2.500 2.500-3 .8-.6 2.200-3.200 2.400-4 .2-.8 2.200-4 2-4.500-.2C8 15 4 14.500 4 12z" fill="#FF8FB1" ${w}/><path d="M12 8V4.500" ${w}/><circle cx="12" cy="3.600" r="1.300" fill="#FFB627"/>`,
  booster: `<path d="M12 2.500c3.500 2.500 5 6 4.500 10.500h-9C7 8.500 8.500 5 12 2.500z" fill="#FFF4DC" ${w}/><circle cx="12" cy="8.500" r="1.900" fill="#4FB8FF" ${w}/><path d="M7.500 10.500 4.500 15l3 .5M16.500 10.500l3 4.500-3 .5" fill="#F2542D" ${w}/><path d="M9.500 15.500 12 21l2.500-5.500z" fill="#FFB627" ${w}/>`,
  crown: `<path d="M3.500 8 8 11.500 12 5l4 6.500L20.500 8 19 18.500H5z" fill="#FFB627" ${w}/><circle cx="12" cy="4.500" r="1.500" fill="#F2542D"/><circle cx="3.500" cy="7.500" r="1.300" fill="#F2542D"/><circle cx="20.500" cy="7.500" r="1.300" fill="#F2542D"/>`,
  home: `<path d="M4 11 12 4l8 7v8.500H4z" fill="#F2542D" ${w}/><path d="M10 19.500v-5h4v5" fill="#FFF4DC" ${w}/>`,
  gear: `<path d="M12 3.500l1.600 2.300 2.700-.7.600 2.700 2.600 1-1.100 2.600 1.700 2.200-2.200 1.700.3 2.800-2.800.2-1.300 2.400-2.500-1.200-2.500 1.200-1.300-2.400-2.800-.2.300-2.800-2.200-1.700 1.700-2.200-1.100-2.600 2.600-1 .6-2.700 2.700.7z" fill="#B9A78C" ${w}/><circle cx="12" cy="12" r="3" fill="#FFF4DC" ${w}/>`,
  back: `<path d="M14.500 5 7.500 12l7 7" fill="none" stroke="#2B1D14" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  close: `<path d="M6 6l12 12M18 6 6 18" fill="none" stroke="#2B1D14" stroke-width="3" stroke-linecap="round"/>`,
  star: `<path d="M12 3l2.700 5.800 6.300.7-4.700 4.300 1.300 6.200L12 16.900 6.400 20l1.300-6.200L3 9.500l6.300-.7z" fill="#FFB627" ${w}/>`,
  lock: `<rect x="5" y="10.500" width="14" height="10" rx="2.500" fill="#B9A78C" ${w}/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500" fill="none" ${w}/><circle cx="12" cy="15" r="1.500" fill="#2B1D14"/>`,
  check: `<path d="M5 12.500l4.500 4.500L19 7" fill="none" stroke="#2F9E77" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/>`,
  heart: `<path d="M12 20C5 15 3 11.500 3.500 8.500 4 5.500 8.500 4 12 8c3.500-4 8-2.500 8.500.5C21 11.500 19 15 12 20z" fill="#F2542D" ${w}/>`,
  heartOff: `<path d="M12 20C5 15 3 11.500 3.500 8.500 4 5.500 8.500 4 12 8c3.500-4 8-2.500 8.500.5C21 11.500 19 15 12 20z" fill="#FFF4DC" ${w}/>`,
  brush: `<path d="M13.500 3.500h7v4.500h-7z" fill="#FFF4DC" ${w}/><path d="M16 3.500V8M18.300 3.500V8" ${w}/><path d="M20.500 8v2.500a2 2 0 0 1-2 2h-3.200L7 20.700a2.300 2.300 0 0 1-3.300-3.300L13.500 8z" fill="#4FB8FF" ${w}/>`,
  calendar: `<rect x="3.500" y="5" width="17" height="15.500" rx="2.500" fill="#FFF4DC" ${w}/><path d="M3.500 10h17V7.500A2.500 2.500 0 0 0 18 5H6a2.500 2.500 0 0 0-2.500 2.500z" fill="#F2542D" ${w}/><path d="M8 3v4M16 3v4" ${w}/><path d="m12 11.500 1 2 2.200.3-1.600 1.500.4 2.200-2-1-2 1 .4-2.200-1.600-1.500 2.200-.3z" fill="#FFB627"/>`,
  bag: `<path d="M5 8h14l1.200 12.500H3.800z" fill="#4FB8FF" ${w}/><path d="M8.500 10.500V7a3.500 3.500 0 0 1 7 0v3.500" fill="none" ${w}/>`,
  shirt: `<path d="M3.500 14c0-6 4-10 8.500-10s8.500 4 8.500 10c0 3-3 5.500-8.500 5.500S3.500 17 3.500 14z" fill="#37A567" ${w}/><circle cx="8.500" cy="11" r="2.300" fill="#fff" ${w}/><circle cx="15.500" cy="11" r="2.300" fill="#fff" ${w}/><circle cx="8.800" cy="11.300" r=".9" fill="#2B1D14"/><circle cx="15.200" cy="11.300" r=".9" fill="#2B1D14"/><path d="M9.500 16c1.500 1 3.500 1 5 0" fill="none" ${w}/>`,
  pack: `<path d="M6 9c0-4 2.500-6 6-6s6 2 6 6v9.500a2.500 2.500 0 0 1-2.500 2.500h-7A2.500 2.500 0 0 1 6 18.500z" fill="#F2542D" ${w}/><rect x="8.500" y="13" width="7" height="5.500" rx="1.500" fill="#FFB627" ${w}/><path d="M9.500 8.500h5" ${w}/>`,
  user: `<circle cx="12" cy="8" r="4.500" fill="#FFC98F" ${w}/><path d="M3.500 20.500c.8-4.500 4-6 8.500-6s7.700 1.500 8.500 6z" fill="#4FB8FF" ${w}/>`,
  trophy: `<path d="M7 4h10v5c0 3.500-2 5.500-5 5.500S7 12.500 7 9z" fill="#FFB627" ${w}/><path d="M7 5.500H4c0 3 1 4.500 3.300 5M17 5.500h3c0 3-1 4.500-3.300 5" fill="none" ${w}/><path d="M12 14.500v3M8 20.500h8c0-2-1.500-3-4-3s-4 1-4 3z" fill="#C98A3A" ${w}/>`,
  people: `<circle cx="8" cy="8.500" r="3.500" fill="#FFC98F" ${w}/><circle cx="16.500" cy="9.500" r="3" fill="#C98A5A" ${w}/><path d="M13.500 19.500c.3-3.500 1-5 3.500-5s4.300 1.500 4.500 5z" fill="#37A567" ${w}/><path d="M2.500 20c.4-4.500 2-6 5.500-6s5.100 1.500 5.500 6z" fill="#F2542D" ${w}/>`,
  bot: `<rect x="4.500" y="7.500" width="15" height="11.500" rx="3" fill="#B7C7CF" ${w}/><path d="M12 7.500V4" ${w}/><circle cx="12" cy="3.300" r="1.300" fill="#F2542D"/><circle cx="9" cy="12.500" r="1.600" fill="#2B1D14"/><circle cx="15" cy="12.500" r="1.600" fill="#2B1D14"/><path d="M9.500 16h5" ${w}/>`,
  pause: `<rect x="6" y="5" width="4" height="14" rx="1.500" fill="#2B1D14"/><rect x="14" y="5" width="4" height="14" rx="1.500" fill="#2B1D14"/>`,
  dash: `<path d="M13 2.500 4.500 13.500H11l-1.500 8L19 10h-6.500z" fill="#FFB627" ${w}/>`,
  search: `<circle cx="10.500" cy="10.500" r="6" fill="#FFF4DC" ${w}/><path d="M15 15l5.500 5.500" stroke="#2B1D14" stroke-width="3" stroke-linecap="round"/>`,
  clock: `<circle cx="12" cy="12.500" r="8.500" fill="#FFF4DC" ${w}/><path d="M12 7.500v5l3.500 2" fill="none" ${w}/>`,
  shield: `<path d="M12 3l8 2.500c0 7-2 12-8 15.500-6-3.500-8-8.500-8-15.500z" fill="#4FB8FF" ${w}/><path d="M12 6.500v11c-3-2.200-4.500-5-4.800-9.500z" fill="#CFEBFF"/>`,
  magnet: `<path d="M5 4h4.500v8a2.500 2.500 0 0 0 5 0V4H19v8a7 7 0 0 1-14 0z" fill="#F2542D" ${w}/><path d="M5 8h4.500M14.500 8H19" ${w}/>`,
  wind: `<path d="M3 9h11a2.800 2.800 0 1 0-2.700-3.500M3 13h15a3 3 0 1 1-2.800 4M3 17h7" fill="none" stroke="#1F8FD6" stroke-width="2.600" stroke-linecap="round"/>`,
  scales: `<path d="M12 3c4.500 2 7 5 7 9s-2.500 7-7 9c-4.500-2-7-5-7-9s2.500-7 7-9z" fill="#37A567" ${w}/><path d="M8 9c1.500 1.800 2.700 1.800 4 0 1.300 1.800 2.500 1.800 4 0M8 14c1.500 1.800 2.700 1.800 4 0 1.300 1.800 2.500 1.800 4 0" fill="none" ${w}/>`,
  apple: `<path d="M12 8c-2-2-8-1.500-8 5 0 4.500 3 8 5.500 8 1 0 1.500-.6 2.500-.6s1.500.6 2.500.6c2.500 0 5.500-3.500 5.500-8 0-6.500-6-7-8-5z" fill="#F2542D" ${w}/><path d="M12 8c0-2.500 1-4 3-5" fill="none" ${w}/><path d="M12.500 5.500c-2 .5-3.500-.3-4.500-2 2-.8 3.800 0 4.500 2z" fill="#37A567" ${w}/>`,
  lure: `<circle cx="12" cy="12" r="3" fill="#FFB627" ${w}/><path d="M12 2.500v4M12 17.500v4M2.500 12h4M17.500 12h4M5.300 5.300 8 8M16 16l2.700 2.700M18.700 5.300 16 8M8 16l-2.700 2.700" ${w}/>`,
  egg: `<path d="M12 3c4 0 7 6 7 10.500S16 21 12 21s-7-3-7-7.500S8 3 12 3z" fill="#FFF4DC" ${w}/><path d="M6 11l3 2 3-2 3 2 3-2" fill="none" ${w}/>`,
  world: `<circle cx="12" cy="12" r="9" fill="#4FB8FF" ${w}/><path d="M4 9c3 0 4 2 6 2s1 4 3 5-1 4-2 4.900M14 3.500c-1 2 0 3.500 2 3.500s2 2.500 4.500 3" fill="#37A567" ${w}/>`,
  flame: `<path d="M12 2.500c.5 4 5.500 5.500 5.500 11.500 0 4-2.500 7-5.500 7s-5.500-3-5.500-7c0-2.500 1.500-3.500 2-5.500 1.500.5 2 1.500 2 2.500 1.500-2 2-5 1.500-8.500z" fill="#F2542D" ${w}/><path d="M12 13c2 1.500 2.500 2.500 2.500 4a2.500 2.500 0 0 1-5 0c0-1.500 1.500-2 2.500-4z" fill="#FFB627"/>`,
  sound: `<path d="M4 9.500h4L13 5v14l-5-4.500H4z" fill="#FFF4DC" ${w}/><path d="M16 9c1.500 1.800 1.500 4.200 0 6M18.500 6.500c3 3.300 3 7.700 0 11" fill="none" ${w}/>`,
  edit: `<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z" fill="#FFB627" ${w}/><path d="M13.500 7l3.500 3.500" ${w}/>`,
  medal: `<path d="M7 3h4l2 6H9zM17 3h-4l-2 6h4z" fill="#F2542D" ${w}/><circle cx="12" cy="14.500" r="6" fill="#FFB627" ${w}/><path d="m12 11.300 1 2.100 2.300.3-1.700 1.600.4 2.300-2-1.100-2 1.100.4-2.300-1.700-1.600 2.300-.3z" fill="#FFF4DC"/>`,
};
export function icon(id: string, size = 24): SVGSVGElement {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="ico" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${I[id] ?? I.star}</svg>`;
  return t.content.firstChild as SVGSVGElement;
}
export const ICON_IDS = Object.keys(I);
