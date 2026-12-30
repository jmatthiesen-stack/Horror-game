# Wandelt gekaufte/fremde 3D-Modelle in spieltaugliche GLB-Dateien um.
# Aufruf: /home/claude/blender-env/bin/python blender/convert_assets.py <Quellordner>
# Quellordner enthält: car/*.fbx, boy/*.blend, unity/notebook.fbx (aus dem Unity-Paket)
# Ergebnis: public/assets/car.glb, lukas.glb, notebook.glb
import bpy
import os
import sys
import mathutils
from mathutils import Vector

SRC = sys.argv[sys.argv.index('--') + 1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'assets')


def new_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def meshes():
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def world_bounds(objs):
    pts = []
    for o in objs:
        for c in o.bound_box:
            pts.append(o.matrix_world @ Vector(c))
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return mn, mx


def bake_all():
    """Alle Transformationen in die Geometrie schreiben, damit Maße stimmen (FBX bringt oft Skalierung 0.01/100 mit)."""
    for o in meshes():
        mw = o.matrix_world.copy()
        o.parent = None
        o.data.transform(mw)
        o.matrix_world = mathutils.Matrix.Identity(4)
    bpy.context.view_layer.update()


def normalize(target_len):
    """Auf die längste Kante target_len bringen, Boden bei z=0, Mitte x/y=0."""
    bake_all()
    mn, mx = world_bounds(meshes())
    size = mx - mn
    s = target_len / max(size.x, size.y, size.z)
    for o in meshes():
        o.data.transform(mathutils.Matrix.Scale(s, 4))
    bpy.context.view_layer.update()
    mn, mx = world_bounds(meshes())
    c = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
    for o in meshes():
        o.data.transform(mathutils.Matrix.Translation(-c))
    bpy.context.view_layer.update()
    return s


def decimate(ratio):
    for o in meshes():
        bpy.context.view_layer.objects.active = o
        m = o.modifiers.new('Reduktion', 'DECIMATE')
        m.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=m.name)


def count_tris():
    n = 0
    for o in meshes():
        o.data.calc_loop_triangles()
        n += len(o.data.loop_triangles)
    return n


def export(name):
    path = os.path.join(OUT, name)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True,
                              export_apply=False, use_selection=False)
    print('exportiert', name, os.path.getsize(path) // 1024, 'KB')


# ---- Mercedes GLS 580 (Auto) ----
new_scene()
bpy.ops.import_scene.fbx(filepath=os.path.join(SRC, 'car', 'uploads_files_2787791_Mercedes+Benz+GLS+580.fbx'))
print('Dreiecke vorher:', count_tris())
# Auf echte Länge bringen: ca. 5,2 m (GLS ist ein großer SUV), dann die Dreiecke auf ca. 1/8 reduzieren
normalize(5.2)
decimate(0.12)
print('Dreiecke nachher:', count_tris())
bpy.ops.object.select_all(action='SELECT')
export('car.glb')

# ---- Low-Poly-Figur mit Rig ----
new_scene()
bpy.ops.wm.open_mainfile(filepath=os.path.join(SRC, 'boy', 'final low poly character  rigged.blend'))
for o in list(bpy.context.scene.objects):
    if o.name.startswith('Icosphere'):
        bpy.data.objects.remove(o, do_unlink=True)
print('Figur Dreiecke:', count_tris(), 'Objekte:', [o.name for o in bpy.context.scene.objects][:12])
# Nur Körper und Skelett behalten (Boden, Lampen, Kamera der Quelldatei fliegen raus)
for o in list(bpy.context.scene.objects):
    if o.name not in ('body', 'metarig'):
        bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.object.select_all(action='SELECT')
normalize(1.8)  # ca. 1,80 m groß
export('lukas.glb')

# ---- Notizbuch (Jagdbuch) ----
new_scene()
bpy.ops.import_scene.fbx(filepath=os.path.join(SRC, 'unity', 'notebook.fbx'))
for o in list(bpy.context.scene.objects):
    if o.type != 'MESH' or o.name.startswith('Icosphere'):
        bpy.data.objects.remove(o, do_unlink=True)
print('Notizbuch Dreiecke:', count_tris())
normalize(0.24)
bpy.ops.object.select_all(action='SELECT')
export('notebook.glb')
