"""Original Tết bedding plants, grown at metre scale in Blender.
Run in the background. The export contains four individual plants, with two
lighter meshes per plant. Only the near meshes carry disc florets and vein relief.
"""
from pathlib import Path
from math import cos,sin,pi,tau,sqrt,exp
from random import Random
import json,hashlib,shutil
import bpy
from mathutils import Vector

base=Path(__file__).resolve().parent
out=base.parent/'.scratch/nursery'
out.mkdir(parents=True,exist_ok=True)
targets=[base/'Nursery.blend',base.parent/'src/scene/nursery.glb',base/'nursery.json']
def digest(p):
    return hashlib.sha256(p.read_bytes()).digest() if p.exists() else None
saved=[digest(p) for p in targets]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
mat=bpy.data.materials.new('Lụa cánh hoa')
mat.use_nodes=True
nt=mat.node_tree
bsdf=nt.nodes.get('Principled BSDF')
bsdf.inputs['Roughness'].default_value=.67
c=nt.nodes.new('ShaderNodeVertexColor');c.layer_name='Dye'
nt.links.new(c.outputs['Color'],bsdf.inputs['Base Color'])
V=Vector
U=V((0,0,1))
def radial(a):return V((cos(a),sin(a),0))
def tone(rgb):
    return V([(n/255)**2.2 for n in bytes.fromhex(rgb)])
def figure(label,lod,seed,family,palette):
    rng=Random(seed);rr=rng.uniform;near=lod==0;mid=lod==1
    pos=[];faces=[];dye=[];uv=[]
    low,base,edge=(tone(c) for c in palette)
    stem=tone('72a63c');shade=tone('224927')
    leaf=tone('5c9939' if family==1 else '458a46')
    def p(v,col,u=3.5,t=0):
        pos.append(tuple(v));dye.append((*[min(1.,max(.001,a)) for a in col],1));uv.append((u,1-t))
        return len(pos)-1
    def net(across,down,fn,reverse=False):
        start=len(pos)
        for j in range(down+1):
            for i in range(across+1):
                fn(i/across,j/down)
                if i and j:
                    a=start+j*(across+1)+i
                    quad=(a-across-2,a-across-1,a,a-1)
                    faces.append(tuple(reversed(quad)) if reverse else quad)
    def tube(path,rad,count,rings,light):
        def pt(u,t):
            v=path(t)
            axis=(path(t+.0001)-path(t-.0001)).normalized()
            right=axis.cross(V((1,.13,0))).normalized()
            normal=axis.cross(right)
            p(v+(right*cos(tau*u)+normal*sin(tau*u))*rad(t),light(t),u+3,t)
        net(count,rings,pt)
    # Slightly sinuous stem, not a cylinder planted on the tip of the leaf.
    drift=radial(rr(0,tau))*rr(.011,.032)
    height=[.409,.448,.427,.469][seed%4]
    def branch(t):
        return drift*(t*t)+U*(height*t-.009)+V((.013*sin(5*t)*t,.016*t*sin(4*t),0))
    tube(branch,lambda t:.0049-.0023*t,5 if near else 3,[7,3,1][lod],lambda t:shade.lerp(stem,t*.87))
    def blade(k,start,a,length,w,angle,tooth):
        D=radial(a);B=radial(a+pi/2)
        twist=sin(a*4.13)*.36
        root=branch(start)
        def vein(t):
            return root+D*(t*length)+U*length*(angle*t-.84*t*t+.167*sin(t*pi))+B*length*.129*t*sin(3.18*t+k)
        def point(u,t):
            s=u*2-1
            shape=max(.001,sin(pi*(t**1.16)))**.76
            node=sin(t*7.6*pi+k*.13+.51*s)
            lobes=1.-tooth*(max(node,0)**2*.487+.077*sin(t*pi*18+s))
            width=w*(shape*lobes+.024)
            dist=width*s
            crinkle=sin(t*19+k)*.063*s*s
            rise=w*shape*(.153*(1-abs(s))+.165*s*s+crinkle*.641+twist*s*t)
            v=vein(t)+B*dist+U*rise+D*(.064*abs(s)*length*(1.-t))
            tint=shade.lerp(leaf,.24+.43*t+.19*abs(s)+.08*cos(t*27+a))
            if abs(s)<.09:tint=tint.lerp(stem,.57)
            p(v,tint*(.79+.32*start),1+u,t)
        net(4 if near else 2,[(16 if tooth>.42 else 11),5,2][lod],point,True)
        if near:
            tube(lambda t:vein(t)+U*(.00064+w*.174*max(.001,sin(pi*(min(1,max(0,t))**1.16)))**.76),
             lambda t:.00167*(1-.83*t),3,7,lambda t:stem.lerp(leaf,.27+t*.6))
    count=8 if family!=1 else 7
    for k in range(count):
        a=2.399963*k+.61*seed
        stemPos=.084+.66*k/count if family!=1 else .026+k*.027
        length=(.177-.076*k/count)*(1.09+.17*sin(8.71*k))*(1.09 if family==1 else 1)
        if lod==2 and k%2:continue
        blade(k,stemPos,a,length,(.042 if family!=1 else .034)*(1-.41*k/count),.718+.263*sin(k*4.42)+k*.077+(family==1)*.238,.83 if family!=1 else .432)
    centre=branch(1)
    a=rr(0,tau)
    normal=(U+radial(a)*rr(.053,.32)).normalized()
    right=normal.cross(radial(a+.715)).normalized()
    facing=normal.cross(right)
    radial3=lambda a:right*cos(a)+facing*sin(a)
    # A green cup and reflexed bracts nest over the end of the stem.
    if lod<2:
        def seat(u,t):
            r=.0033+.0182*max(.01,sin(pi*t*.74))**1.5
            p(centre+radial3(tau*u)*r+normal*(t-.9)*.022,shade.lerp(leaf,.34+t*.53),3+u,t)
        net(13 if near else 8,4 if near else 2,seat)
    if near:
        for j in range(11):
            a=j*2.39996
            L=radial3(a);W=radial3(a+pi/2)
            def bract(u,t):
                p(centre+L*(.007+t*.023)+normal*(-.018+.015*t+.003*sin(t*pi)+.003*abs(2*u-1))+W*((u-.5)*.012*(1-t*t)),
                 leaf.lerp(stem,t),1+u,t)
            net(2,3,bract,True)
    # Outer rays on a shallow curve, shorter folded ligules toward the button.
    layouts=[
       [(18,.079,.015,.002),(14,.067,.013,.011),(12,.046,.011,.015)],
       [(24,.086,.011,-.002),(19,.076,.009,.008),(16,.049,.008,.011)],
       [(20,.074,.016,.001),(17,.063,.015,.019),(14,.05,.013,.026),(11,.034,.012,.031),(8,.024,.009,.033)],
       [(16,.077,.016,-.002),(13,.06,.016,.01),(12,.042,.011,.013)]]
    rings=layouts[family]
    if mid:rings=[(14,rings[0][1],rings[0][2]*1.27,rings[0][3]),(9,rings[-2][1],rings[-2][2]*1.6,rings[-2][3])]
    if lod==2:rings=[(9,rings[0][1],.033,.007)]
    for j,(rays,length,w,height) in enumerate(rings):
        for k in range(rays):
            a=(k+j*.527)*tau/rays+rr(-.044,.044)
            axis=radial3(a);across=radial3(a+pi/2)
            R=length*rr(.883,1.105);W=w*rr(.79,1.102)
            S=rr(-.15,.14);twist=rr(-.24,.24);hook=rr(.45,1.28)
            tilt=height+rr(-.004,.007)
            start=(.011 if family==1 else .005)+j*.001
            pigment=base.lerp(edge,rr(.005,.28))
            def petal(u,t):
                if near:t=(0,.192,.417,.652,.822,.936,.984,1)[round(t*7)]
                s=u*2-1
                span=(.08+.88*max(.0001,sin(pi*t**1.403))**.329)*(1-.021*sin(t*19+k))
                if family==1:span*=.97+.105*t
                if lod==2:span=.227+.69*t
                r=start+t*(R-start)-W*.512*abs(s)**3*t**3-.0018*t**7*exp(-18*s*s)+.00123*cos(k*22+s*5)*t**4
                r-=.012*(j>=2)*t**5*hook
                curl=(s*s*.221-.085*exp(-s*s*8)+s*twist*t)*span*W+.0014*t*t*sin(7*t+1.4*s+k)
                lift=tilt*t+.0102*sin(t*pi*.926)-.0048*hook*t**3+.0031*j+.0036*sin(a*13)*t
                if j>0:lift+=(.0068 if family==2 else .00485)*j*t**3*hook
                v=centre+axis*r+across*(s*span*W+S*t*t*R)+normal*(lift+curl)
                tint=low.lerp(pigment,.112+.888*(1.-(1.-t)**1.38)).lerp(edge,(.016+.533*t*t)*(.36+.64*abs(s)))
                p(v,tint*(.81-.054*j+.044*cos(2*pi*s))*(.31+.69*sin(1.54*t)**.61),.014+u*.969,t)
            if lod==2:
                m=len(pos)
                for u,t in [(.5,0),(0,.71),(.5,1),(1,.71),(.5,.56)]:petal(u,t)
                faces.extend([(m,m+4,m+1),(m+4,m+2,m+1),(m,m+3,m+4),(m+4,m+3,m+2)])
            else:net(4 if near and family!=1 else 2,7 if near else 2,petal,True)
    faceR=[.019,.024,.014,.021][family]
    amber=tone('f7a22a' if family!=1 else 'ce6917')
    pollen=tone('ffdd61' if family!=1 else 'ffb427')
    heart=tone('a36519' if family!=1 else '5a2917')
    def disc(u,t):
        r=faceR*(1-t)
        p(centre+radial3(tau*u)*r+normal*(.0127+.013*(1-(r/faceR)**2)+.004*(family==2)),
         amber.lerp(heart,t**1.67),3+u,t)
    net([15,10,6][lod],[3,2,1][lod],disc,True)
    if near:
        # The gold eye is a spiral of individually raised tubular florets.
        for n in range(64):
            a=n*2.39996;r=sqrt((n+.3)/64)
            d=radial3(a);off=centre+d*(faceR*r)+normal*(.0127+.013*(1-r*r)+.004*(family==2))
            c=heart.lerp(amber,r*r).lerp(pollen,.5*rr(.46,1)+.28*r)
            x=len(pos)
            for k in range(3):p(off+radial3(a+k*tau/3)*.00265,c*.44)
            p(off+normal*rr(.0029,.0069)+d*.0018,c)
            for k in range(3):faces.append((x+k,x+(k+1)%3,x+3))
    if family!=1 and lod<2:
        start=.519 if family==0 else .631
        az=seed*1.781
        r=radial(az)
        def twig(t):
            return branch(start)+r*(.115*t)+U*(.117*t-.043*t*t)+U*(.039*t*t*t)
        tube(twig,lambda t:.0027*(1-.39*t),4 if near else 3,4 if near else 2,lambda t:stem*(.61+t*.27))
        end=twig(1)
        def bud(u,t):
            rr=.018*sin(pi*t)**.616
            p(end+radial(u*tau)*rr+U*(t*.043-.007),
              leaf.lerp(pigment,min(1,(t*1.22)**2.37)),u,t)
        net(9 if near else 5,6 if near else 3,bud)
        if near:
            for k in range(7):
                a=k*tau/7
                def cup(u,t):
                    p(end+radial(a+(u-.5)*(1.-t*t))*(.005+.0146*sin(.91*t*pi))+
                     U*(.034*t-.006),stem.lerp(leaf,t),u+1,t)
                net(2,4,cup)
    name=label+'_'+str(lod)
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(pos,[],faces);mesh.update()
    assert not mesh.validate()
    coloring=mesh.color_attributes.new('Dye','FLOAT_COLOR','POINT')
    for c,rgba in zip(coloring.data,dye):c.color=rgba
    uvs=mesh.uv_layers.new(name='Lamina')
    for poly in mesh.polygons:
        poly.use_smooth=True
        for i in poly.loop_indices:
            uvs.data[i].uv=uv[mesh.loops[i].vertex_index]
    mesh.materials.append(mat)
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    obj.location.x=family*.512;obj.location.y=lod*.435
    return obj
species=[
 ('Hong',100,0,('a32a49','ff81a2','fff4f1')),
 ('DongTien',117,1,('ad2924','ff552b','ffb459')),
 ('DaiDoa',126,2,('cb5304','ffb80d','fff687')),
 ('Bach',131,3,('df9a77','fff6e8','fffefa'))]
for plant,seed,family,palette in species:
    for lod in range(3):figure(plant,lod,seed,family,palette)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Nursery.blend'),compress=True)
glb=out/'nursery.glb'
bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',export_yup=True,export_animations=False,
 export_vertex_color='ACTIVE',export_materials='NONE')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(glb))
report={}
for o in bpy.context.scene.objects:
    if o.type!='MESH':continue
    assert o.data.uv_layers and o.data.color_attributes
    assert o.dimensions.z<.6 and o.dimensions.z>.35
    report[o.name]=dict(triangles=len(o.data.polygons),vertices=len(o.data.vertices))
assert len(report)==12
report['bytes']=glb.stat().st_size
print(report);(out/'nursery.json').write_text(json.dumps(report,indent=2))
assert saved==[digest(p) for p in targets]
for p in targets:shutil.copyfile(out/p.name,p)
