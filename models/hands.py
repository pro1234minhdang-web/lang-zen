"""Original lofted hand with common web, articulated thumb and carrying shape keys.
Run with Blender in background. All design stations in mm, in the game's frame.
Dorsum +X. Thumb +Z. Wrist points toward +Y. The pole is along Z at (-30,-12).
"""
from pathlib import Path
from math import sin,cos,pi,tau,atan2,exp
from mathutils import Vector
import bpy,bmesh,json,hashlib
from shutil import copyfile
base=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.unit_settings.system="METRIC"

outputs=[base/'Hands.blend',base.parent/'src/scene/hands.glb',base/'hands.json']
cache=base.parent/'.scratch'/'articulated-hand'
cache.mkdir(parents=True,exist_ok=True)
def digest(path):
    return hashlib.sha256(path.read_bytes()).digest() if path.exists() else None
original=[digest(p) for p in outputs]
digits=['Little','Ring','Middle','Index','Thumb']
def game(pt):return Vector((pt[0],-pt[2],pt[1]))*.001
def geometry(pose,fine):
    groups=[];chains=[]

    points=[];faces=[];pigment=[]
    closed=pose=='Carry';open=pose=='Present'
    def v(x,y,z,t=(1,1,1)):
        points.append((x*.001,-z*.001,y*.001))
        pigment.append((*t,1))
        return len(points)-1
    def tube(a,b,skip=()):
        assert len(a)==len(b)
        for i in range(len(a)):
            if i not in skip:faces.append((a[i-1],a[i],b[i],b[i-1]))
    # Ulnar edge, metacarpal fan, thumb mound, hollows and wrist crease.
    stations=[(85,27,21),(72,26,20),(59,25.5,19),(53,26,18),
              (49,27,17),(41,31,18),(30,35,20),(18,39,20),(7,40,18),
              (-3,40,15),(-12,40,13),(-18,40,11)]
    palm=[]
    for k,(height,width,depth) in enumerate(stations):
        row=[]
        for s in [1,-1]:
            for j in (range(17) if s==1 else range(16,-1,-1)):
                u=j/8-1
                mound=exp(-((height-21)/22)**2)
                arch=(1-.94*u**4)**.44
                digit=cos(pi*(j%4-2)/2)
                fan=max(0,min(1,(26-height)/44))
                edge=sin(pi*(1-abs(u))*.5)
                y=height+fan*(7.4*max(0,-u)**2.9+2.6*max(0,u)**3+1.7*digit)
                x=depth*arch+.8*digit*edge*fan
                if s<0:
                    x+=mound*(6*exp(-((u-.64)/.38)**2)+4.2*exp(-((u+.72)/.32)**2)-3.5*edge)
                    if closed:x+=1.8+4*abs(u)*fan
                else:x+=.9*fan*digit+1.5*mound*edge
                x=s*x-4*u*u*fan+1.8*fan
                z=u*width+1.4*mound
                t=1-.065*(k==4)-.055*(k==11)-.09*(s==-1)*mound
                row.append(v(x,y,z,(t,t*(.955+.045*edge),t*(.93+.07*edge))))
        # The four medial edges here become the thumb's socket.
        if k:tube(palm[-1],row,(17,) if 5<=k<=8 else ())
        palm.append(row)
    faces.append(tuple(reversed(palm[0])))
    # Four proximal rows share their web edges. The plane normal of each
    # station follows the flexion of the two interphalangeal joints.
    def digit(root,centres,radii,breadths,thumb=False):
        n=len(root)
        previous=root
        path=[Vector(pt) for pt in centres]
        name=digits[len(chains)]
        # The web shares palm weights, the two knuckle rings are blended
        # across the hinge and the nail plates follow the last phalanx.
        root_pos=sum([Vector((points[i][0],points[i][2],-points[i][1])) for i in root],Vector())*(1000/len(root))
        chains.append([game(p) for p in [root_pos,path[3],path[6],path[-1]]])
        weights=[(.55,.45,0,0),(.08,.92,0,0),(0,.86,.14,0),(0,.51,.49,0),
                 (0,.17,.83,0),(0,0,.83,.17),(0,0,.5,.5),(0,0,.16,.84)]+[(0,0,0,1)]*4
        frames=[]
        for k,p in enumerate(path):
            direction=(path[min(len(path)-1,k+1)]-path[max(0,k-1)]).normalized()
            lateral=Vector((0,-1,0)) if thumb else Vector((0,0,1))
            across=lateral.cross(direction).normalized()
            if thumb:across.negate()
            lateral=(lateral-direction*lateral.dot(direction)).normalized()
            row=[]
            for i in range(n):
                angle=tau*((i+.5)/n-.25)
                c=cos(angle);s=sin(angle)
                back=c*radii[k]*(1 if c>0 else 1.05)
                xyz=p+across*back+lateral*s*breadths[k]
                tone=1.-.09*(k in (3,6))-.056*max(0,-c)
                row.append(v(*xyz,(tone, tone*(.98-.055*(k>=7)),tone*(.97-.09*(k>=7)))))
            groups.append((name,row,weights[k]))
            frames.append((p,across,lateral))
            tube(previous,row);previous=row
        faces.append(tuple(previous))
        # Low convex nail plates. A single vertex-coloured material follows
        # each character's skin tint and the curled pose.
        last=None
        for k in range(7,11):
            p,w,z=frames[k]
            row=[]
            for j in range(-2,3):
                f=j*.5
                a=p+w*(radii[k]*(.984-.116*f*f))+z*(breadths[k]*f*(.52 if k in (7,10) else .656))
                row.append(v(*a,(1.18,1.065,1.08) if k!=10 else (1.26,1.23,1.19)))
            groups.append((name,row,(0,0,0,1)))
            if last:tube(last,row,(0,))
            last=row
    last=palm[-1]
    for finger in range(4):
        start=4*finger
        root=last[start:start+5]+last[29-start:34-start]
        length=[59,72,79,73][finger]
        z0=[-29.4,-9.4,10.7,30.1][finger]
        y0=[-13,-18,-18,-16][finger]
        flex=[1.27,1.1,1,.81][finger]
        xs=[.3,-1.4,-9,-17,-27,-41,-50,-53,-52,-48,-42,-39]
        ys=[-24,-32,-36,-39,-40,-37,-30,-19,-8,-1,3,4]
        centres=[]
        for k,t in enumerate([.069,.19,.34,.4,.47,.60,.682,.73,.81,.91,.97,1.]):
            x=-(1.4*(finger-1.5)**2+flex*(3*t+26*t*t))
            y=y0-length*(t-.11*t**3*flex)
            z=z0+(finger-1.5)*3.1*t
            if closed:
                x=xs[k]+(1.5-finger)**2*-.89+(finger==0)*1.8
                y=ys[k]+(finger==0)*(4 if k<5 else -6)+(finger==3)*.8
                z=z0*.945
            if open:
                x=-1.04*(finger-1.5)**2-(4.65 if finger in (0,3) else 2.5)*t**1.4
                y=y0-t*length
                z=z0+(finger-1.5)*7.25*t
            centres.append((x,y,z))
        r=[.827,.966,1,.974][finger]
        digit(root,centres,[a*r for a in (10.4,9.4,9.1,9.55,9.0,7.7,7.9,7.2,6.98,6.57,4.82,2.38)],
                            [a*r for a in (9.2,8.9,9.1,9.43,9.09,7.8,8.3,7.8,7.3,6.88,5.1,2.74)])
    root=[palm[k][16] for k in range(4,9)]+[palm[k][17] for k in range(8,3,-1)]
    # CMC opposition, MP and IP flexion.
    if closed:
        path=[(-4,27,35),(-10,24,40),(-18,21,42),(-22,17,44),(-27,12,45),(-34,7,46),
              (-39,2,45),(-43,-3,44),(-47,-7,41),(-50,-11,39),(-51,-14,38),(-52,-16,37)]
    else:
        path=[(-5,27,35),(-11,22,39),(-16,17,41),(-20,13,43),(-23,8,45),(-26,1,46),
              (-28,-6,46),(-29,-10,45),(-30,-15,44),(-31,-20,42),(-31,-23,41),(-31,-25,40)]
        if open:path=[(x*.6,y,z+19*(k/11)) for k,(x,y,z) in enumerate(path)]
    digit(root,path,[12.5,12,11.8,11.9,11.8,10.5,10.6,10,10,9.2,7.4,4.9],
          [17,15,13,12.5,12,10.5,10.8,10.7,10,9.5,8.2,4.6],True)
    mesh=bpy.data.meshes.new(pose)
    mesh.from_pydata(points,[],faces)
    bm=bmesh.new();bm.from_mesh(mesh)
    # Only the five raised nail shells may have open boundaries.
    assert len([e for e in bm.edges if e.is_boundary])==70
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    bm.to_mesh(mesh);bm.free();mesh.update()
    # Point tint follows subdivision. UVs project onto the back and fingertips.
    colour=mesh.color_attributes.new('Pigment','FLOAT_COLOR','POINT')
    for c,t in zip(colour.data,pigment):c.color=t
    uv=mesh.uv_layers.new(name='Palm')
    for face in mesh.polygons:
        for i in face.loop_indices:
            p=mesh.vertices[mesh.loops[i].vertex_index].co
            uv.data[i].uv=(.5+p.y*5.,.54+p.z*5.)
    ob=bpy.data.objects.new(pose,mesh);scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active=ob
    root=ob.vertex_groups.new(name='Wrist')
    root.add(list(range(12*34)),1.,'REPLACE')
    for name in digits:
        for i in [1,2,3]:ob.vertex_groups.new(name=f'{name}_{i}')
    for name,row,weights in groups:
        for n,w in enumerate(weights):
            if w>0:ob.vertex_groups[f'{name}_{n}' if n else 'Wrist'].add(row,w,'REPLACE')
    if fine:
        mod=ob.modifiers.new('Knuckles','SUBSURF');mod.levels=1;mod.render_levels=1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    for face in ob.data.polygons:face.use_smooth=True
    return ob,chains

def make_rig(chains):
    arm=bpy.data.armatures.new('Five digits')
    rig=bpy.data.objects.new('Carpal',arm)
    scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig
    rig.select_set(True);rig.show_in_front=True
    arm.display_type='STICK'
    bpy.ops.object.mode_set(mode='EDIT')
    root=arm.edit_bones.new('Wrist')
    root.head=game([0,56,0]);root.tail=game([0,-11,0])
    for name,chain in zip(digits,chains):
        last=root
        for i in range(3):
            bone=arm.edit_bones.new(f'{name}_{i+1}')
            bone.parent=last;bone.use_connect=i>0
            bone.head=chain[i];bone.tail=chain[i+1]
            bone.align_roll(Vector((0,-1,0)))
            last=bone
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig

m=bpy.data.materials.new("Skin")
m.use_nodes=True;mat=m.node_tree.nodes.get("Principled BSDF")
mat.inputs["Base Color"].default_value=(.64,.37,.25,1)
mat.inputs["Roughness"].default_value=.63
rig=None
for fine in [False,True]:
    hand,chains=geometry("BanTay" if fine else "Xa",fine)
    hand.shape_key_add(name="Basis")
    for name in ["Present","Carry"]:
        ob,_=geometry(name,fine)
        key=hand.shape_key_add(name=name)
        assert len(key.data)==len(ob.data.vertices)
        for q,p in zip(key.data,ob.data.vertices):q.co=p.co
        bpy.data.objects.remove(ob,do_unlink=True)
    hand.data.materials.append(m)
    if not rig:rig=make_rig(chains)
    mod=hand.modifiers.new('Finger rig','ARMATURE');mod.object=rig
    hand.parent=rig
    for point in hand.data.vertices:
        assert abs(sum(g.weight for g in point.groups)-1.)<1.e-4
    hand.hide_set(not fine)

bpy.context.view_layer.objects.active=hand
bpy.ops.wm.save_as_mainfile(filepath=str(cache/'Hands.blend'))
for child in rig.children:child.hide_set(False)
out=cache/'hands.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,export_animations=False,
    export_morph=True,export_morph_normal=True,export_vertex_color='ACTIVE')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(out))
ob=bpy.data.objects['BanTay']
assert ob.data.uv_layers and ob.data.color_attributes and len(ob.data.shape_keys.key_blocks)==3
for part in [ob,bpy.data.objects['Xa']]:
    assert len(part.vertex_groups)==16 and len(part.find_armature().data.bones)==16
    assert all(abs(sum(g.weight for g in v.groups)-1.)<1.e-3 for v in part.data.vertices)
report={'bones':[b.name for b in ob.find_armature().data.bones],'triangles':len(ob.data.polygons),'crowd':len(bpy.data.objects['Xa'].data.polygons),'keys':list(ob.data.shape_keys.key_blocks.keys()),
        'bytes':out.stat().st_size,'blender':bpy.app.version_string}
print(report);(cache/'hands.json').write_text(json.dumps(report,indent=2))

assert original==[digest(p) for p in outputs],'Another editor changed the hand kit'
for path in outputs:copyfile(cache/path.name,path)
