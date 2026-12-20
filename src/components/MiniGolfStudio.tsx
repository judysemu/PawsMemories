import runtime from '../../shared/woodland/play.js?raw';
import React,{useEffect,useRef} from 'react';
import * as THREE from 'three';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {mountStudio} from '../../shared/woodland/studio';
import {authedFetch} from '../api';

async function requestDesign(prompt:string){
 const r=await authedFetch('/api/spatial-generator/minigolf/mesh',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt}),timeoutMs:95000} as RequestInit & {timeoutMs:number});
 const data=await r.json();
 if(!r.ok)throw Error(data.error||'Generation unavailable');
 return data
}
export default function MiniGolfStudio(){
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>mountStudio(root.current,THREE,GLTFExporter,(d:unknown)=>{
  window.open('https://millbrook-crossing.rob353827.chatgpt.site/#mesh='+encodeURIComponent(JSON.stringify(d)),'_blank','noopener,noreferrer')
 },requestDesign,runtime),[]);
 return <div ref={root}/>;
}
