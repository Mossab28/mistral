#!/usr/bin/env python3
"""Découpe un PNG pleine page en tuiles (sans dépendance). Usage: slice_png.py in.png out_prefix tile_h"""
import sys, zlib, struct
def read(p):
    d=open(p,'rb').read(); pos=8; idat=b''
    while pos<len(d):
        n,=struct.unpack('>I',d[pos:pos+4]); t=d[pos+4:pos+8]; c=d[pos+8:pos+8+n]; pos+=12+n
        if t==b'IHDR': w,h,bd,ct,_,_,il=struct.unpack('>IIBBBBB',c)
        elif t==b'IDAT': idat+=c
    assert bd==8 and il==0 and ct in (2,6)
    bpp=3 if ct==2 else 4; stride=w*bpp; raw=zlib.decompress(idat); rows=[]; prev=bytearray(stride); i=0
    for _ in range(h):
        f=raw[i]; line=bytearray(raw[i+1:i+1+stride]); i+=1+stride
        if f==1:
            for x in range(bpp,stride): line[x]=(line[x]+line[x-bpp])&255
        elif f==2:
            for x in range(stride): line[x]=(line[x]+prev[x])&255
        elif f==3:
            for x in range(stride): line[x]=(line[x]+(( line[x-bpp] if x>=bpp else 0)+prev[x])//2)&255
        elif f==4:
            for x in range(stride):
                a=line[x-bpp] if x>=bpp else 0; b=prev[x]; c=prev[x-bpp] if x>=bpp else 0
                p=a+b-c; pa=abs(p-a); pb=abs(p-b); pc=abs(p-c)
                line[x]=(line[x]+(a if pa<=pb and pa<=pc else b if pb<=pc else c))&255
        rows.append(line); prev=line
    return w,h,ct,rows
def write(p,w,ct,rows):
    def ch(t,c): return struct.pack('>I',len(c))+t+c+struct.pack('>I',zlib.crc32(t+c))
    raw=b''.join(b'\0'+bytes(r) for r in rows)
    open(p,'wb').write(b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',w,len(rows),8,ct,0,0,0))+ch(b'IDAT',zlib.compress(raw,6))+ch(b'IEND',b''))
src,prefix,th=sys.argv[1],sys.argv[2],int(sys.argv[3])
w,h,ct,rows=read(src); n=0
for y in range(0,h,th):
    part=rows[y:y+th]
    if len(part)<th//3 and n: break
    n+=1; write(f'{prefix}-{n:02d}.png',w,ct,part)
print(n)
