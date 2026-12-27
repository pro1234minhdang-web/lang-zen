"""Make publishable copies without machine-local Blender workspace paths.

Run inside Blender with --background --factory-startup --disable-autoexec.
The source models are never saved in place. Reopen and check every copy.
"""
import bpy
from pathlib import Path
root=Path(__file__).resolve().parents[1]
folder=root/'models'
out=root/'.scratch/portable-blends'
out.mkdir(exist_ok=True,parents=True)
for source in sorted(folder.glob('*.blend')):
    bpy.ops.wm.open_mainfile(filepath=str(source),load_ui=True,use_scripts=False)
    for scr in bpy.data.screens:
        for area in scr.areas:
            for sp in area.spaces:
                if sp.type=='FILE_BROWSER' and sp.params:
                    # This is a fixed-size field. Flush bytes left after
                    # the terminating zero of a shorter directory name.
                    sp.params.directory=b'/'*384
                    sp.params.directory=b'//'
    for im in bpy.data.images:
        if im.source!='FILE':continue
        assert len(im.packed_files)==1 and len(im.pixels)>100, im.name
        fname=Path(im.filepath_raw).name
        im.filepath_raw='/'*384
        im.filepath_raw='//textures/'+fname
        pack=im.packed_files[0]
        if not pack.is_property_readonly('filepath'):
            pack.filepath='/'*384
            pack.filepath=im.filepath_raw
        else:print('QA: readonly',im.name)
    bpy.context.preferences.filepaths.save_version=0
    def inventory():
        return (sorted((obj.name,obj.type,len(obj.data.vertices) if obj.type=='MESH' else None) for obj in bpy.data.objects),
          sorted((im.name,len(im.packed_files),len(im.pixels)) for im in bpy.data.images if im.source=='FILE'),len(bpy.data.actions))
    before=inventory()
    dest=out/source.name
    assert dest!=source
    bpy.ops.wm.save_as_mainfile(filepath=str(dest),relative_remap=False,compress=True,copy=True)
    bpy.ops.wm.open_mainfile(filepath=str(dest),load_ui=False,use_scripts=False)
    assert before==inventory(), source.name
    print('QA:',source.name,len(before[0]),len(before[1]),before[2])
