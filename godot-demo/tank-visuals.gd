extends RefCounted
## Batch repeated animated track geometry while retaining the editable GLB hierarchy.
## This is shared by the inspection scene and the actual courtyard model.
var root: Node3D
var batches: Array = []

func _init(tank: Node3D) -> void:
	root = tank
	var groups: Dictionary = {}
	for instance in root.find_children("*","MeshInstance3D",true,false):
		var ancestor: Node = instance
		var is_track := false
		while ancestor!=root:
			if str(ancestor.name).begins_with("Track_"):
				is_track = true
				break
			ancestor = ancestor.get_parent()
		if not is_track or instance.mesh==null:continue
		var key = instance.mesh.get_rid().get_id()
		if not groups.has(key):groups[key] = []
		groups[key].append(instance)
	for key in groups:
		var sources = groups[key]
		var batch = MultiMeshInstance3D.new()
		var multimesh = MultiMesh.new()
		multimesh.transform_format = MultiMesh.TRANSFORM_3D
		multimesh.mesh = sources[0].mesh
		multimesh.instance_count = sources.size()
		batch.multimesh = multimesh
		batch.name = "InstancedTrackParts"+str(batches.size())
		root.add_child(batch)
		for source in sources:source.visible = false
		batches.append({"multimesh":multimesh,"sources":sources})
	sync()
	print("TANK_INSTANCING batches=",batches.size()," parts=",groups.values().reduce(func(sum,parts):return sum+parts.size(),0))

func sync() -> void:
	var inverse = root.global_transform.affine_inverse()
	for batch in batches:
		for i in range(batch.sources.size()):
			batch.multimesh.set_instance_transform(i,inverse*batch.sources[i].global_transform)

static func make_crew(parent: Node3D,x: float,side: int,index: int) -> Node3D:
	var unit = load("res://assets/tank/armoured-crew.glb").instantiate()
	parent.add_child(unit)
	var pose_index = (0 if side>0 else 1)+(2 if index%2==1 else 0)
	var poses = unit.find_children("CrewPose*","Node3D",true,false)
	assert(poses.size()==4,"Armoured crew must expose all four reference poses")
	for pose in poses:pose.visible = str(pose.name)=="CrewPose"+str(pose_index)
	unit.position = Vector3(x,1.465,side*1.90)
	return unit
