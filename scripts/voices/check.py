# Conferência objetiva de um áudio: o que o reconhecedor entendeu (erro de palavras), sotaque (fonemas) e tom de voz.
import os, re, sys, unicodedata
def add_dlls():
    import torch
    os.add_dll_directory(os.path.join(os.path.dirname(torch.__file__),"lib"))
    os.environ["PATH"]=os.path.join(os.path.dirname(torch.__file__),"lib")+os.pathsep+os.environ["PATH"]
def norm(s):
    s=unicodedata.normalize("NFD",s.lower()); s="".join(c for c in s if not unicodedata.combining(c))
    return re.findall(r"[a-z0-9]+",s)
def wer(a,b):
    a,b=norm(a),norm(b); d=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        p,d[0]=d[0],i
        for j,y in enumerate(b,1): p,d[j]=d[j],min(d[j]+1,d[j-1]+1,p+(x!=y))
    return d[-1]/max(1,len(a))
class Phones:
    """Reconhecedor de fonemas (Apache-2.0): 'dia' vira dʒ no Brasil e d em Portugal; 's' final vira s ou ʃ."""
    def __init__(s):
        import torch
        from transformers import AutoProcessor, Wav2Vec2ForCTC, Wav2Vec2FeatureExtractor
        from huggingface_hub import hf_hub_download
        import json
        n="facebook/wav2vec2-lv-60-espeak-cv-ft"
        s.fe=Wav2Vec2FeatureExtractor.from_pretrained(n); s.m=Wav2Vec2ForCTC.from_pretrained(n).eval()
        s.v={v:k for k,v in json.load(open(hf_hub_download(n,"vocab.json"),encoding="utf-8")).items()}
        s.t=torch
    def __call__(s,wav16):
        with s.t.no_grad(): ids=s.m(**s.fe(wav16,sampling_rate=16000,return_tensors="pt")).logits.argmax(-1)[0].tolist()
        out=[];p=None
        for i in ids:
            if i!=p and not s.v[i].startswith("<"): out.append(s.v[i])
            p=i
        return out
def accent(ph):  # serve só de curiosidade: o fonema final não separa Brasil de Portugal; use Accent
    j=" ".join(ph); aff=len(re.findall("dʒ|tʃ",j)); return {"palatal":aff,"sh_final":len(re.findall("ʃ",re.sub("tʃ","",j)))}
SITES=re.compile(r"[td](?:[ií]|es?\b)",re.I)
class Accent:
    """Quanto dos "ti/di/te/de" soa à brasileira (tch/dj): compara as probabilidades do reconhecedor de fonemas em cada t/d.
    Conferido com vozes prontas na mesma frase: 3 do Brasil deram 14 a 16 de 15; 2 de Portugal deram 0."""
    def __init__(s,cuda=True):
        s.p=Phones(); s.d="cuda" if cuda else "cpu"; s.p.m.to(s.d); ix={v:k for k,v in s.p.v.items()}
        s.a=[ix[k] for k in ("tʃ","dʒ","tɕ","dʑ","tʃʲ") if k in ix]; s.t=[ix[k] for k in ("t","d","t̪","d̪","tʲ","dʲ") if k in ix]
    def __call__(s,y16,text):
        import numpy as np
        with s.p.t.no_grad(): L=s.p.m(s.p.fe(y16,sampling_rate=16000,return_tensors="pt").input_values.to(s.d)).logits[0].float().softmax(-1).cpu().numpy()
        a,t=L[:,s.a].sum(1),L[:,s.t].sum(1); c=a+t; n=0
        for i in range(1,len(c)-1):
            if c[i]>.2 and c[i]>=c[i-1] and c[i]>c[i+1]: n+=np.log10((a[max(0,i-2):i+3].max()+1e-9)/(t[max(0,i-2):i+3].max()+1e-9))>-2
        return int(n),len(SITES.findall(text))
