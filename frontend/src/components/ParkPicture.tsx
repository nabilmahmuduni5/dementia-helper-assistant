// FR-17: the picture to describe. An original drawing made for this app: a busy afternoon in a park,
// with many small things going on, as picture-description tests need.
// If you have a licensed copy of another picture, save it as frontend/public/speech-picture.png: it is shown instead.
import { useState } from "react";

const ink = "#16244d";
const skin = "#f1c9a5";

function Park() {
  return (
    <svg viewBox="0 0 640 420" role="img" aria-label="A busy afternoon in a park" className="h-auto w-full rounded-lg border-2 border-sky bg-white">
      <g stroke={ink} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        {/* sky, sun, cloud, ground, path */}
        <rect x="0" y="0" width="640" height="420" fill="#e3eeff" stroke="none" />
        <circle cx="585" cy="55" r="28" fill="#f5c52b" />
        <g fill="#fff"><ellipse cx="360" cy="60" rx="46" ry="20" /><ellipse cx="395" cy="48" rx="30" ry="18" /><ellipse cx="330" cy="50" rx="26" ry="16" /></g>
        <rect x="0" y="250" width="640" height="170" fill="#bfe0a3" stroke="none" />
        <path d="M250 420 C300 350 380 320 470 300 L520 300 C440 330 370 360 340 420 Z" fill="#f2e6c9" stroke="none" />
        <line x1="0" y1="250" x2="640" y2="250" />

        {/* tree with a kite stuck in it */}
        <rect x="70" y="140" width="26" height="130" fill="#9a6a43" />
        <g fill="#6aa760"><circle cx="83" cy="100" r="56" /><circle cx="38" cy="132" r="36" /><circle cx="128" cy="130" r="38" /></g>
        <polygon points="138,44 160,72 138,104 116,72" fill="#e4572e" />
        <line x1="138" y1="44" x2="138" y2="104" /><line x1="116" y1="72" x2="160" y2="72" />
        <path d="M138 104 C150 125 132 140 146 160 C158 178 150 200 168 236" fill="none" />
        <path d="M146 160 l-7 -6 l2 10 z M152 190 l-7 -5 l2 10 z" fill="#f5c52b" />

        {/* girl pointing at the kite */}
        <line x1="170" y1="330" x2="167" y2="362" /><line x1="181" y1="330" x2="184" y2="362" />
        <polygon points="158,332 194,332 176,286" fill="#d9418c" />
        <line x1="168" y1="294" x2="146" y2="256" /><line x1="173" y1="300" x2="158" y2="316" />
        <circle cx="176" cy="272" r="13" fill={skin} />
        <path d="M163 268 C165 252 188 252 189 268 L196 282" fill="none" stroke="#6b3e1f" strokeWidth="5" />

        {/* bench with a woman knitting, her wool rolling away, a cat after it */}
        <rect x="250" y="198" width="124" height="10" fill="#b07a4f" /><rect x="250" y="232" width="124" height="10" fill="#b07a4f" />
        <line x1="258" y1="242" x2="258" y2="266" /><line x1="366" y1="242" x2="366" y2="266" />
        <rect x="290" y="196" width="32" height="40" rx="10" fill="#7b5ec2" />
        <line x1="298" y1="236" x2="296" y2="262" /><line x1="314" y1="236" x2="318" y2="262" />
        <circle cx="306" cy="184" r="12" fill={skin} />
        <circle cx="306" cy="168" r="7" fill="#c9ccd4" /><path d="M294 182 C296 170 316 170 318 182" fill="none" stroke="#c9ccd4" strokeWidth="5" />
        <line x1="296" y1="218" x2="328" y2="210" /><line x1="300" y1="208" x2="330" y2="220" />
        <path d="M326 216 C350 250 360 300 392 298" fill="none" stroke="#e4572e" strokeWidth="2" />
        <circle cx="398" cy="298" r="10" fill="#e4572e" />
        <g fill="#5a5a66"><ellipse cx="442" cy="300" rx="20" ry="10" /><circle cx="420" cy="292" r="9" /><polygon points="414,286 416,277 421,285" /><polygon points="422,284 427,276 428,286" /></g>
        <path d="M461 298 C474 290 470 276 480 272" fill="none" />
        <line x1="430" y1="309" x2="424" y2="318" /><line x1="452" y1="309" x2="460" y2="318" />

        {/* barbecue with smoke, the cook looking at his phone */}
        <path d="M498 282 A32 22 0 0 0 562 282 Z" fill="#3a3f4d" />
        <line x1="498" y1="282" x2="562" y2="282" />
        <line x1="512" y1="300" x2="504" y2="334" /><line x1="548" y1="300" x2="556" y2="334" />
        <g fill="#b5482b"><rect x="508" y="274" width="16" height="7" rx="3.5" /><rect x="530" y="274" width="16" height="7" rx="3.5" /></g>
        <g fill="none" stroke="#8a90a0" strokeWidth="3"><path d="M515 268 C505 250 525 240 512 220" /><path d="M535 266 C527 246 547 236 534 210" /><path d="M552 268 C547 252 562 242 552 226" /></g>
        <line x1="584" y1="320" x2="580" y2="360" /><line x1="596" y1="320" x2="600" y2="360" />
        <rect x="574" y="250" width="32" height="72" rx="8" fill="#3d7bd9" />
        <rect x="580" y="262" width="20" height="56" fill="#fff" />
        <line x1="578" y1="268" x2="568" y2="246" /><rect x="562" y="234" width="10" height="16" rx="2" fill="#16244d" />
        <circle cx="590" cy="236" r="13" fill={skin} />

        {/* dog running off with a sausage */}
        <ellipse cx="470" cy="372" rx="30" ry="13" fill="#a8743f" />
        <circle cx="438" cy="360" r="12" fill="#a8743f" />
        <path d="M444 352 l8 12" stroke="#6b4423" strokeWidth="5" />
        <rect x="414" y="360" width="20" height="7" rx="3.5" fill="#b5482b" />
        <line x1="452" y1="382" x2="436" y2="398" /><line x1="462" y1="384" x2="458" y2="404" /><line x1="484" y1="383" x2="498" y2="400" /><line x1="492" y1="380" x2="512" y2="392" />
        <path d="M498 366 C512 356 512 344 520 340" fill="none" />

        {/* picnic blanket with spilled juice */}
        <polygon points="30,352 236,346 252,412 14,416" fill="#f6c1c1" />
        <g strokeWidth="1.5"><line x1="80" y1="350" x2="72" y2="415" /><line x1="132" y1="349" x2="132" y2="414" /><line x1="184" y1="347" x2="192" y2="413" /><line x1="24" y1="384" x2="244" y2="380" /></g>
        <ellipse cx="96" cy="396" rx="26" ry="8" fill="#ffb347" stroke="none" opacity="0.9" />
        <rect x="104" y="372" width="14" height="24" rx="2" fill="#fff" transform="rotate(70 111 384)" />
        <ellipse cx="190" cy="372" rx="26" ry="9" fill="#fff" />
        <path d="M176 370 L200 362 L204 370 Z" fill="#f5c52b" />
      </g>
    </svg>
  );
}

export function SpeechPicture() {
  const [own, setOwn] = useState(true);
  return own
    ? <img src="/speech-picture.png" alt="The picture to describe" onError={() => setOwn(false)} className="h-auto w-full rounded-lg border-2 border-sky" />
    : <Park />;
}
