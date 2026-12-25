"""Build the two poses of the dealer glove in card-width units.
Run with Python 3, NumPy and SciPy. Only the quantized mesh ships to the browser.
"""
from pathlib import Path
import struct
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.interpolate import PchipInterpolator

def bell(v):
    return np.exp(-v*v)

def smooth(v):
    t = np.clip(v,0,1)
    return t*t*(3-2*t)

def join(a,b,k):
    return np.minimum(a,b)-np.maximum(k-abs(a-b),0)**2/(4*k)

# The glove points down the table. Each row describes a transverse section
# as longitudinal position, lateral offset, height, half-width, half-depth.
step=.010
origin=np.array([-.92,-.15,-.23])
X,Y,Z=np.ogrid[-.92:.69:step,-.15:1.85:step,-.23:.71:step]
X,Y,Z=[q.astype('f') for q in (X,Y,Z)]

class Sections:
    def __init__(self,rows):
        values=np.asarray(rows)
        self.low,self.high=values[0,0],values[-1,0]
        self.spline=PchipInterpolator(values[:,0],values[:,1:])
    def __call__(self,y):
        return np.moveaxis(self.spline(np.clip(y,self.low,self.high)).astype('f'),-1,0)
    def shape(self,n=2):
        x,z,w,t=self(Y)
        radius=(abs((X-x)/w)**n+abs((Z-z)/t)**n)**(1/n)
        return np.maximum((radius-1)*np.minimum(w,t),np.maximum(self.low-Y,Y-self.high))

# Rounded hand, broad at the metacarpals, narrowing on the little finger side.
palm=Sections([
    [.657,-.074,.151,.024,.015],[.702,-.063,.161,.237,.055],
    [.755,-.057,.174,.324,.096],[.84,-.036,.181,.361,.125],
    [.938,-.017,.19,.376,.147],[1.012,-.02,.195,.381,.151],
    [1.121,-.029,.205,.367,.144],[1.284,-.031,.212,.327,.137],
    [1.425,-.013,.219,.275,.134],[1.517,-.008,.215,.255,.13],
    [1.69,.014,.217,.271,.14],[1.74,.018,.22,.015,.01]])
# The thumb turns out from the radial side of the palm rather than hanging
# beside the other fingers. The thenar web meets the base of the index.
thumb=Sections([
    [.393,-.664,.038,.012,.012],[.403,-.665,.042,.049,.04],
    [.436,-.661,.054,.082,.064],[.514,-.630,.081,.096,.081],
    [.59,-.601,.101,.099,.085],[.637,-.572,.11,.103,.091],
    [.706,-.524,.119,.12,.096],[.807,-.429,.131,.143,.104],
    [.918,-.343,.141,.164,.118],[1.034,-.304,.149,.156,.129],
    [1.177,-.238,.16,.14,.132],[1.315,-.191,.179,.104,.097],
    [1.41,-.132,.19,.028,.049]])
d=join(palm.shape(2.32),thumb.shape(2.14),.098)
# Taper, splay, contact height, bow and interphalangeal joints of each digit.
data=[
    (-.29,-.347,.048,.876,.095,.001,.045),
    (-.099,-.114,.002,.889,.096,.005,.04),
    (.093,.12,.091,.89,.089,.053,.063),
    (.268,.349,.271,.941,.077,.091,.074)]
digits=[]
for i,(root,tip,start,end,r,lift,bow) in enumerate(data):
    rows=[]
    for f,radius in [(0,.145),(.012,.46),(.034,.70),(.077,.84),(.135,.872),
                     (.213,.842),(.262,.936),(.322,.864),(.454,.89),(.534,.988),
                     (.602,.962),(.707,.906),(.831,1.04),(.94,1.075),(1,1.023),(1.1,.7)]:
        arc=np.sin(f*np.pi)
        cx=tip+(root-tip)*smooth(f)+[.009,-.002,-.005,.01][i]*arc
        # Arch of the fingers, with the last two knuckles already raised.
        height=.069+lift+(.126-lift)*smooth(f)+bow*arc
        rows.append([start+(end-start)*f,cx,height,r*radius,r*radius*(.86+.12*f)])
    digit=Sections(rows)
    digits.append(digit)
    d=join(d,digit.shape(2.16),.006+.091*smooth((Y-.608)/.25))

# One vertex per surface cell, centered on the zero crossings. Assemble the
# oriented quads around each sign-changing edge, then relax the surface.
def surface(field):
    shape=np.array(field.shape)-1
    inds=np.zeros((*shape,3),'f')
    counts=np.zeros(shape,'i')
    quad=[]
    for axis in range(3):
        u,v,w=np.roll(np.eye(3,dtype=int),-axis,axis=0)
        coords=np.argwhere(np.diff(field<0,axis=axis))
        a=field[tuple(coords.T)]
        b=field[tuple((coords+u).T)]
        crossing=coords+u*(a/(a-b))[:,None]
        indices=np.array([np.ravel_multi_index(tuple((coords-lag).T),shape)
                          for lag in (v+w,w,np.zeros(3,dtype=int),v)]).T
        for col in indices.T:
            inds.reshape(-1,3)[col]+=crossing
            counts.ravel()[col]+=1
        indices[a>0]=indices[a>0,::-1]
        quad.append(indices)
    active=counts>0
    q=(np.cumsum(active)-1)[np.concatenate(quad)]
    pos=(inds[active]/counts[active,None])*step+origin
    left,right=q.ravel(),np.roll(q,-1,axis=1).ravel()
    degree=np.bincount(left).reshape((-1,1))
    for weight in [.58,-.44,.58,-.44,.45]:
        avg=np.column_stack([np.bincount(left,weights=col[right]) for col in pos.T])/degree
        pos+=weight*(avg-pos)
    return pos,q

p,quad=surface(d)
x,y,z=p.copy().T
strength=smooth((z-.119)/.143)
base=np.ones(len(x))
# Small, asymmetrical pinches at the finger joints, with lace-thin side seams.
deform=np.zeros_like(p)
curl=np.zeros_like(p)
# Give each pad a rigid tip. Blend the motion within the connected surface
# so neighboring fingertips can pass close together without influencing one another.
def distance(sec):
    cx,cz,r,dep=sec(y)
    sdf=(((abs(x-cx)/r)**2.16+(abs(z-cz)/dep)**2.16)**(1/2.16)-1)*np.minimum(r,dep)
    return np.maximum(sdf,np.maximum(sec.low-y,y-sec.high))
owner=np.argmin([distance(sec) for sec in digits+[thumb,palm]],axis=0)
for i,sec in enumerate(digits+[thumb]):
    cx,cz,r,dep=sec(y)
    u=(x-cx)/r
    f=(y-sec.low)/(sec.high-sec.low)*(1.1 if i<4 else 1)
    h=(z-cz)/dep
    weight=bell((u/1.15)**6)*smooth((f+.015)*55)*smooth((1.08-f)*5)
    top=weight*smooth(h*1.4)
    base-=.085*weight*smooth((abs(u)-.48)*1.9)*smooth(f*8)
    joint=np.zeros(len(p))
    for j in ([.253,.543] if i<4 else [.237,.5]):
        line=f-j+.019*u*u+.018*u*np.sin(5*i+8*j)
        crease=bell(line/.018)+.54*bell((line-.037+.01*u)/.014)
        joint+=.006*bell((f-j)/.091)-.008*crease
        base-=.16*crease*top
    # Side panel seam and reinforced top of each fingertip.
    line=abs(u)-.806+.045*np.sin(12*f+i)
    stitch=bell(line/.093)*smooth((f-.025)*24)
    joint+=.003*stitch
    base-=.18*stitch*top
    deform[:,2]+=top*joint
    if i<4:
        # Close the fingers around the card. The ring and pinky flex more,
        # keeping the index and middle pads in contact with the felt.
        bend=smooth((.965-f)/.817)*(owner==i)
        curl[:,0]+=bend*[.037,.012,-.011,-.039][i]
        curl[:,1]+=bend*[.016,.007,.068,.126][i]
        curl[:,2]+=bend*[-.006,-.012,.025,.046][i]+top*.023*bell((f-.56)/.16)
    else:
        bend=(owner==i)*smooth((.419-f)/.289)
        curl[:,0]+=bend*.098
        curl[:,1]+=bend*.082
        curl[:,2]+=bend*.04
    if i==4:continue
    root=data[i][0]
    track=x-root*(1.06-.63*(y-.86))
    v=y-data[i][3]
    knuckle=bell(track/.075)*bell(v/.092)
    cap=bell((v-.05+.91*track**2)/.014)*bell(track/.095)
    tendon=bell(track/.052)*bell((y-1.135)/.243)
    deform[:,2]+=strength*(.032*knuckle-.01*cap+.015*tendon)
    base+=strength*(.081*knuckle-.14*cap+.029*tendon)
    curl[:,2]+=strength*.009*knuckle

# Three stitched welts in the glove back, cloth gathering over the wrist
# and small diagonal tension folds from the thumb towards the cuff.
for i in [-1,0,1]:
    u=x+.024-i*(.153-.115*(y-.98))
    mask=strength*smooth((y-.927-.028*i)*13)*smooth((1.423-y-.025*i)*12)
    ridge=bell(u/.012)
    grooves=bell((abs(u)-.018)/.0095)
    deform[:,2]+=mask*(.009*ridge-.004*grooves)
    base+=mask*(.045*ridge-.13*grooves)
creaseLines=[
    (1.47,.037,.018,.14,.28),(1.417,-.06,.012,-.163,.165),
    (1.371,.17,.013,.17,.165),(1.317,-.17,.012,-.165,.111),
    (1.213,.31,.01,.216,.081),(1.018,-.42,.009,-.26,.107),
    (1.055,-.35,.012,-.24,.125),(1.13,-.18,.008,-.225,.077)]
for mid,slope,h,c,w in creaseLines:
    t=y-mid-(x-c)*slope+.01*np.sin(x*14+mid*11)
    mask=strength*bell((x-c)/w)
    fold=bell(t/.015)
    deform[:,2]+=mask*h*(.8*bell((t+.028)/.022)-fold)
    base-=mask*.18*fold
# Occlusion is baked from neighboring glove volume, not a fixed light direction.
coords=((p-origin)/step).T
vol=(d<0).astype('f')
for blur,size in [(2.4,1.28),(6,1.18)]:
    coverage=map_coordinates(gaussian_filter(vol,blur),coords,order=1)
    base*=np.clip(1-size*(coverage-.405),.4,1.045)
base*=1-.36*smooth((y-1.397)/.063)
base*=1-.075*smooth((.11-z)/.07)
p+=deform
# Relax only motion on the mesh graph, keeping seams and creases intact.
left,right=quad.ravel(),np.roll(quad,-1,axis=1).ravel()
degree=np.bincount(left)[:,None]
for _ in range(54):
    nearby=np.column_stack([np.bincount(left,weights=col[right]) for col in curl.T])/degree
    curl+=.75*(nearby-curl)
# Finely indexed triangles shared by both poses, encoded in little endian.
tri=quad[:,[0,1,2,0,2,3]].reshape(-1,3)
assert len(p)<65536 and tri.min()==0 and tri.max()==len(p)-1
assert np.isfinite(p).all() and np.max(abs(p))<2
mesh=np.column_stack((p*16384,curl*16384,np.clip(base,0,1.12)*26000))
outfile=Path(__file__).resolve().parents[1]/'public'/'play'/'glove.bin'
with open(outfile,'wb') as dst:
    dst.write(struct.pack('<II',len(p),tri.size))
    dst.write(np.rint(mesh).astype('<i2').tobytes())
    dst.write(tri.astype('<u2').tobytes())
print(len(mesh),'vertices',len(tri),'triangles',outfile.stat().st_size,'bytes')
