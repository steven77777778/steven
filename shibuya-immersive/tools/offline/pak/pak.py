import json,struct,zlib,base64,os
import numpy as np
class Pak:
    """[u32 'SPK1'][u32 header bytes][json][blobs, 8 byte aligned]; big numeric blobs are raw-deflated"""
    def __init__(s,name,meta=None): s.name=name; s.meta=meta or {}; s.b={}; s.d=b''
    def add(s,k,data,typ=None,deflate=None):
        if isinstance(data,np.ndarray): typ=typ or {'uint8':'u8','int8':'i8','int16':'i16','uint16':'u16','uint32':'u32','float32':'f32','int32':'i32'}[data.dtype.name]; data=data.tobytes(); deflate=True if deflate is None else deflate
        raw=len(data)
        if deflate: c=zlib.compressobj(9,zlib.DEFLATED,-15); data=c.compress(data)+c.flush()
        s.d+=b'\0'*(-len(s.d)%8); s.b[k]=[len(s.d),len(data),typ or 'bin',raw if deflate else 0]; s.d+=data
    def save(s,dirs):
        h=json.dumps({'meta':s.meta,'blobs':s.b},separators=(',',':'),ensure_ascii=False).encode(); h+=b' '*(-(len(h)+8)%8); raw=b'SPK1'+struct.pack('<I',len(h))+h+s.d
        for d in dirs: os.makedirs(d,exist_ok=True); open(f'{d}/{s.name}.js','w').write(f'(self.__PAK=self.__PAK||{{}})["{s.name}"]="'+base64.b64encode(raw).decode()+'";')
        print(s.name,f'{len(raw)/1e6:.2f} MB raw, {len(raw)*4/3/1e6:.2f} MB file',len(s.b),'blobs'); return raw
