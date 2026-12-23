import React,{useEffect,useRef,useState} from 'react';
import {X} from 'lucide-react';
import useDialogSurface from './useDialogSurface';

const key='storyweaver:icon:book-star-v2';
function remember(){
  try{localStorage.setItem(key,'seen')}catch{}
}
function shouldPrompt(){
  if(!navigator.standalone&&!window.matchMedia('(display-mode: standalone)').matches)return false;
  try{return !localStorage.getItem(key)}catch{return true}
}

export default function IconUpdate(){
  const [open,setOpen]=useState(shouldPrompt);
  const [help,setHelp]=useState(false);
  const dialog=useRef(null);
  const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const android=/Android/.test(navigator.userAgent);
  const url=new URL(import.meta.env.BASE_URL,location.origin).href;
  function close(){
    remember();
    setOpen(false);
    setHelp(false);
  }
  useDialogSurface(dialog,close,open);
  useEffect(()=>{
    window.addEventListener('appinstalled',remember);
    return ()=>window.removeEventListener('appinstalled',remember);
  },[]);
  return <>
    <button className="icon-guide" onClick={()=>setOpen(true)}>앱 아이콘</button>
    {open&&<div className="modal-backdrop" onClick={close}>
      <section className="install-sheet icon-sheet" role="dialog" aria-modal="true" aria-labelledby="icon-title"
        ref={dialog} data-overlay-open="true" onClick={e=>e.stopPropagation()}>
        <button className="sheet-close icon-button" aria-label="닫기" onClick={close}><X size={22}/></button>
        <img width="80" height="80" src={import.meta.env.BASE_URL+'icon.svg'} alt="초록색 바탕에 펼친 책과 금빛 별"/>
        <h2 id="icon-title">{help?'홈 화면 아이콘 바꾸기':'새 아이콘이 보이나요?'}</h2>
        {help?<div className="install-instructions">
          <p>{apple?'Safari':android?'Chrome':'앱을 설치한 브라우저'}에서 아래 주소를 열어 주세요.</p>
          <code>{url}</code>
          <p>{apple?'공유 → 홈 화면에 추가 → 추가를 누르세요.':android?'메뉴(⋮) → 홈 화면에 추가를 누르세요. 이미 설치되어 있다면 Chrome에서 앱을 열고 자동 업데이트를 기다려 주세요.':'주소창의 앱 설치 버튼을 이용하세요. 이미 설치했다면 브라우저에서 사이트를 열고 자동 업데이트를 기다려 주세요.'}</p>
          <p>기기에만 저장한 책이 사라질 수 있어요. 기존 앱을 지우기 전에 책을 내보내거나 새 앱에서 책과 사진을 확인하세요.</p>
        </div>:<p>홈 화면에 예전 아이콘이 보이면 기기에 맞는 변경 방법을 확인하세요.</p>}
        <button className="primary" onClick={help?close:()=>setHelp(true)}>{help?'확인했어요':'아이콘 변경 방법 보기'}</button>
        {!help&&<button className="icon-dismiss" onClick={close}>이미 새 아이콘이에요</button>}
      </section>
    </div>}
  </>;
}
