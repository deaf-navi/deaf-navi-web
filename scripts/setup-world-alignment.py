"""One-time preparation on a dedicated World host. Never used by a worker.

Run from the staged release with python3 -IB scripts/setup-world-alignment.py.
Requires the existing context-v1 installation. Never accepts article data.
"""
import hashlib
import mmap
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'ops/world'))
from alignment import DIGESTS, DIR, checked

LAB = 'Xenova/LaBSE/resolve/147002d501fc76ecd313c631999ea796520fea74/'
DENSE = 'sentence-transformers/LaBSE/resolve/836121a0533e5664b21c7aacc5d22951f2b8b25b/'
FP = 'MoritzLaurer/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7/resolve/b5113eb38ab63efdd7f280f8c144ea8b13f978ce/'


def require(ok):
    if not ok:
        raise ValueError('unexpected model file or directory')


def install(name, source):
    path = DIR/name
    require(not path.is_symlink())
    if not path.exists():
        require(shutil.disk_usage(DIR).free > 16*1024**3)
        with tempfile.TemporaryDirectory(dir=DIR) as work:
            tmp = Path(work)/name
            if isinstance(source, str):
                subprocess.run(['curl','-q','-fsSL','--proto','=https','--proto-redir','=https',
                    '--max-time','540','--connect-timeout','10','--limit-rate','5M',
                    '--max-filesize','1116115065','-o',str(tmp),'https://huggingface.co/'+source],
                    check=True)
            else:
                tmp.write_bytes(source)
            with tmp.open('rb') as f:
                digest=hashlib.sha256()
                while chunk:=f.read(1048576):
                    digest.update(chunk)
                require(digest.hexdigest()==DIGESTS[name])
            tmp.chmod(0o644)
            os.link(tmp,path)
    checked(name,lambda _:None)
    print('verified',name)


# Construct an external-data view of the pinned FP32 graph. TensorProto.raw_data
# is referenced by file offset and length, retaining exactly the original bytes.
def var(n):
    require(n>=0)
    return bytes([n]) if n<128 else bytes([128+(n&127)])+var(n>>7)


def tag(n,x):
    return var((n<<3)+2)+var(len(x))+x


def ext(k,v):
    return tag(13,tag(1,k.encode())+tag(2,str(v).encode()))


def descriptor(buf):
    def readvar(pos):
        n=0
        for i in range(10):
            v=buf[pos]
            pos+=1
            n|=(v&127)<<(7*i)
            if v<128:
                return n,pos
        raise ValueError('invalid varint')

    def transform(start,end,depth):
        arr=[]
        pos=start
        while pos<end:
            ini=pos
            wire,pos=readvar(pos)
            field,kind=wire>>3,wire&7
            if kind==2:
                length,pos=readvar(pos)
                right=pos+length
            elif kind==0:
                _,right=readvar(pos)
            elif kind in (1,5):
                right=pos+(8 if kind==1 else 4)
            else:
                raise ValueError('unexpected protobuf wire type')
            require(pos<=right<=end)
            if depth==2:
                require(field not in (13,14))
            if depth<2 and field==(7 if depth==0 else 5):
                require(kind==2)
                arr.append(tag(field,transform(pos,right,depth+1)))
            elif depth==2 and kind==2 and field==9 and right-pos>=16384:
                arr.append(ext('location','fp.onnx')+ext('offset',pos)+ext('length',right-pos)+var(14<<3)+var(1))
            else:
                require(right-ini<80*1024*1024)
                arr.append(buf[ini:right])
            pos=right
        return b''.join(arr)
    return transform(0,len(buf),0)


if __name__=='__main__':
    os.umask(0o022)
    require(DIR.resolve()==DIR and DIR.parent.is_dir())
    DIR.mkdir(exist_ok=True)
    require(DIR.stat().st_uid==0 and not DIR.stat().st_mode&0o022)
    checked('context-v1/nli-tokenizer.json',lambda _:None)
    install('lab.onnx',LAB+'onnx/model_quantized.onnx')
    install('lab.json',LAB+'tokenizer.json')
    install('dense.bin',DENSE+'2_Dense/model.safetensors')
    install('fp.onnx',FP+'onnx/model.onnx')
    with (DIR/'fp.onnx').open('rb') as f, mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ) as buf:
        data=descriptor(buf)
    require(hashlib.sha256(data).hexdigest()==DIGESTS['fp-map.onnx'])
    install('fp-map.onnx',data)
