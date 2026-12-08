extends Node3D
## Native 3D visual slice: authored PBR meshes, real shadows, animated crews and physical impacts.

var camera: Camera3D
var environment: Environment
var hero: CharacterBody3D
var hero_goal := Vector3(6,0,0.6)
var tower: Node3D
var tank: Node3D
var enemies: Array = []
var friends: Array = []
var corpses: Array = []
var bolts: Array = []
var effects: Array = []
var animations: Array = []
var templates: Dictionary = {}
var batches: Dictionary = {}
var time := 0.0
var spawn_clock := 0.0
var tower_clock := 1.0
var tank_clock := 2.5
var blast_ready := 0.0
var sim_paused := false
var high_quality := true
var cinematic := false
var capture := false
var benchmark := false
var shot := -1
var fps_label: Label
var status_label: Label
var camera_target := Vector3(-1,3,0)
var desired_target := Vector3(-1,3,0)
var camera_position := Vector3(13,6.8,14)
var desired_position := Vector3(13,6.8,14)
var orbiting := false
var selected_view := 1
var rng := RandomNumberGenerator.new()
var frame_times: Array = []
var previous_frame := 0
var marks_material: StandardMaterial3D
var green: StandardMaterial3D
var purple: StandardMaterial3D
var stone: StandardMaterial3D
var metal: StandardMaterial3D
var corpse_count := 0
var benchmark_start := 0
var sample_start := 0
var hero_mesh: Node3D
var qa_mode := false
var cinematic_raised := false

func _ready() -> void:
	rng.seed = 84162
	var args = OS.get_cmdline_user_args()
	capture = args.has("--capture")
	benchmark = args.has("--benchmark")
	qa_mode = args.has("--qa")
	cinematic = capture or args.has("--tour")
	high_quality = RenderingServer.get_current_rendering_method() != "gl_compatibility"
	print("DEVICE: ",RenderingServer.get_video_adapter_name()," RENDERER: ",RenderingServer.get_current_rendering_method())
	for key in ["siege_tower","assault_tank","necromancer","skeleton","mage","zombie"]:
		templates[key] = load("res://assets/"+key+".glb")
	_build_materials()
	_build_lighting()
	_build_world()
	_build_army()
	_finish_batches()
	_build_camera()
	_build_hud()
	if args.has("--still") or args.has("--gallery"):fps_label.hide()
	set_view(1,true)
	if args.has("--still"):
		var i = args.find("--still")
		if i+1<args.size(): selected_view = int(args[i+1])
		set_view(selected_view,true)
		call_deferred("_save_still")
	previous_frame = Time.get_ticks_usec()
	benchmark_start = previous_frame
	print("SCENE_READY enemies=",enemies.size()," renderer=",RenderingServer.get_current_rendering_method())
	if qa_mode:call_deferred("_run_qa")
	if args.has("--gallery"):call_deferred("_save_gallery")

func _material(color: Color,rough: float=0.8,emit: float=0.0) -> StandardMaterial3D:
	var m = StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = rough
	if emit>0:
		m.emission_enabled = true
		m.emission = color
		m.emission_energy_multiplier = emit
	return m

func _build_materials() -> void:
	stone = _material(Color(0.65,0.64,0.62),0.9)
	stone.albedo_texture = load("res://assets/dstone_albedo.png")
	stone.normal_enabled = true
	stone.normal_texture = load("res://assets/dstone_normal.png")
	stone.normal_scale = 0.6
	stone.vertex_color_use_as_albedo = true
	metal = _material(Color(0.12,0.13,0.15),0.48)
	metal.metallic = 0.75
	green = _material(Color(0.44,0.72,0.31),0.4,1.8)
	purple = _material(Color(0.48,0.28,0.68),0.36,2.5)
	marks_material = _material(Color(0.11,0.085,0.067),0.98)

func _build_lighting() -> void:
	var world = WorldEnvironment.new()
	environment = Environment.new()
	world.environment = environment
	environment.background_mode = Environment.BG_COLOR
	environment.background_color = Color(0.018,0.024,0.035)
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color(0.31,0.37,0.46)
	environment.ambient_light_energy = 0.30
	environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	environment.tonemap_exposure = 1.05
	environment.fog_enabled = true
	environment.fog_light_color = Color(0.065,0.085,0.105)
	environment.fog_light_energy = 0.4
	environment.fog_density = 0.015
	environment.fog_height = 0.5
	environment.fog_height_density = 0.13
	add_child(world)
	var moon = DirectionalLight3D.new()
	moon.rotation_degrees = Vector3(-43,-28,0)
	moon.light_color = Color(0.85,0.81,0.69)
	moon.light_energy = 2.0
	moon.shadow_enabled = true
	moon.directional_shadow_max_distance = 65
	moon.shadow_blur = 1.5
	moon.shadow_bias = 0.04
	add_child(moon)
	var warm = DirectionalLight3D.new()
	warm.rotation_degrees = Vector3(-25,135,0)
	warm.light_color = Color(0.35,0.52,0.78)
	warm.light_energy = 1.2
	add_child(warm)
	_light(Vector3(-3,5,-3),Color(0.54,0.34,0.79),1.3,9)
	_light(Vector3(0,3.2,3),Color(0.43,0.29,0.7),1.2,7)
	_light(Vector3(4,2,1),Color(0.61,0.76,0.5),0.5,5)
	_apply_quality()

func _light(pos: Vector3,color: Color,energy: float,radius: float) -> OmniLight3D:
	var l = OmniLight3D.new()
	l.position = pos
	l.light_color = color
	l.light_energy = energy
	l.omni_range = radius
	l.omni_attenuation = 1.4
	add_child(l)
	return l

func _box(pos: Vector3,size: Vector3,mat: Material,parent: Node3D=null) -> MeshInstance3D:
	if parent==null:parent = self
	var m = MeshInstance3D.new()
	var mesh = BoxMesh.new()
	mesh.size = size
	m.mesh = mesh
	m.material_override = mat
	parent.add_child(m)
	m.position = pos
	return m

func _batch_box(key: String,pos: Vector3,size: Vector3,rot: Vector3=Vector3.ZERO,color: Color=Color.WHITE) -> void:
	if not batches.has(key): batches[key] = []
	batches[key].append([Transform3D(Basis.from_euler(rot).scaled(size),pos),color])

func _finish_batches() -> void:
	for key in batches:
		var mi = MultiMeshInstance3D.new()
		var mm = MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = true
		mm.mesh = BoxMesh.new()
		mm.instance_count = batches[key].size()
		for i in range(mm.instance_count):
			mm.set_instance_transform(i,batches[key][i][0])
			mm.set_instance_color(i,batches[key][i][1])
		mi.multimesh = mm
		mi.material_override = stone if key!="iron" else metal
		add_child(mi)

func _solid_box(pos: Vector3,size: Vector3) -> void:
	var body = StaticBody3D.new()
	var shape = CollisionShape3D.new()
	var box_shape = BoxShape3D.new()
	box_shape.size = size
	shape.shape = box_shape
	body.add_child(shape)
	add_child(body)
	body.position = pos

func _cylinder_between(a: Vector3,b: Vector3,radius: float,mat: Material) -> void:
	var obj = MeshInstance3D.new()
	var mesh = CylinderMesh.new()
	mesh.top_radius = radius*0.66
	mesh.bottom_radius = radius
	mesh.height = a.distance_to(b)
	mesh.radial_segments = 7
	obj.mesh = mesh
	obj.material_override = mat
	add_child(obj)
	obj.position = (a+b)/2
	obj.quaternion = Quaternion(Vector3.UP,(b-a).normalized())

func _model(key: String,parent: Node3D=null) -> Node3D:
	if parent==null:parent = self
	var model = templates[key].instantiate()
	parent.add_child(model)
	return model

func _animate(model: Node3D,speed: float=1) -> void:
	for player in model.find_children("*","AnimationPlayer",true,false):
		for anim_name in player.get_animation_list():
			player.get_animation(anim_name).loop_mode = Animation.LOOP_LINEAR
			player.play(anim_name)
			player.seek(rng.randf()*1.2)
			player.speed_scale = speed
			animations.append([player,speed])

func _build_world() -> void:
	var ground = _box(Vector3(0,-0.13,0),Vector3(100,0.25,100),stone)
	var ground_mat = stone.duplicate()
	ground_mat.uv1_scale = Vector3(55,55,55)
	ground_mat.albedo_color = Color(0.25,0.23,0.20)
	ground_mat.normal_scale = 1.1
	ground.material_override = ground_mat
	_solid_box(Vector3(0,-0.25,0),Vector3(100,0.5,100))
	# Broken, uneven paving; one native instanced batch for hundreds of physical-looking slabs.
	for x in range(-17,11):
		for z in range(-12,13):
			if rng.randf()<0.47:continue
			var c = rng.randf_range(0.36,0.63)
			_batch_box("paving",Vector3(x*0.86+rng.randf_range(-0.1,0.1),0.015+rng.randf()*0.015,z*0.88),Vector3(rng.randf_range(0.65,0.82),0.045,rng.randf_range(0.65,0.84)),Vector3(0,rng.randf_range(-0.09,0.09),0),Color(c,c,c))
	# Gates, curtain walls and an actual arched opening behind the army.
	for z in range(-24,25):
		if abs(z)<4:continue
		for row in range(5):
			_batch_box("wall",Vector3(-11,0.36+row*0.68,z*0.95+(row%2)*0.45),Vector3(1.0,0.64,0.91),Vector3(0,0,rng.randf_range(-0.013,0.013)),Color(0.71,0.73,0.76))
		if z%2==0:_batch_box("wall",Vector3(-11,3.72,z*0.95),Vector3(1.12,0.85,0.7))
		_solid_box(Vector3(-11,1.8,z*0.95),Vector3(1,3.6,0.95))
	for i in range(20):
		var a = float(i)/19*PI
		_batch_box("arch",Vector3(-11,2.1+sin(a)*3.1,cos(a)*3.5),Vector3(1.3,0.68,0.67),Vector3(a-PI/2,0,0))
	for side in [-1,1]:
		var center = Vector3(-11,0,side*5.4)
		var column = MeshInstance3D.new()
		var cylinder = CylinderMesh.new()
		cylinder.top_radius = 1.35
		cylinder.bottom_radius = 1.65
		cylinder.height = 6.4
		cylinder.radial_segments = 12
		column.mesh = cylinder
		column.material_override = stone
		column.position = center+Vector3.UP*3.2
		add_child(column)
		var roof = MeshInstance3D.new()
		var cone = CylinderMesh.new()
		cone.top_radius = 1.6
		cone.bottom_radius = 1.4
		cone.height = 0.45
		cone.radial_segments = 12
		roof.mesh = cone
		roof.material_override = stone
		roof.position = center+Vector3.UP*6.4
		add_child(roof)
		for merlon in range(10):
			var angle = merlon/10.0*TAU
			_batch_box("battlements",center+Vector3(cos(angle)*1.45,6.92,sin(angle)*1.45),Vector3(0.55,0.8,0.55),Vector3(0,-angle,0),Color(0.55,0.55,0.55))
		for k in range(6):
			var a = k/6.0*TAU
			_cylinder_between(center+Vector3(cos(a)*1.6,0.2,sin(a)*1.6),center+Vector3(cos(a)*1.4,6.1,sin(a)*1.4),0.11,_material(Color(0.56,0.50,0.37)))
		_light(center+Vector3(1.5,4,0),Color(0.51,0.69,0.37),1.0,6)
	# The Necropolis silhouette: buttressed chapel and narrow emissive windows.
	for row in range(2):
		_batch_box("chapel",Vector3(-19,2.6+row*4.4,0),Vector3(10-row*3,5-row,9-row*3),Vector3.ZERO,Color(0.58,0.60,0.65))
	for z in [-5.2,-2.6,0,2.6,5.2]:
		_cylinder_between(Vector3(-15,0,z),Vector3(-17,7,z),0.38,stone)
		_box(Vector3(-15.4,3,z),Vector3(0.06,2.4,0.25),green)
	for x in [-23,-17]:
		for z in [-4,4]:
			_cylinder_between(Vector3(x,7,z),Vector3(x,13,z),0.65,stone)
	# Framing vegetation and scattered grave markers.
	var bark = _material(Color(0.115,0.098,0.083),0.95)
	for i in range(13):
		var pos = Vector3(rng.randf_range(-25,25),0,(1 if i%2 else -1)*rng.randf_range(14,23))
		var height = rng.randf_range(4.2,8.0)
		_cylinder_between(pos,pos+Vector3(0.3,height,0),0.2,bark)
		for branch in range(4):
			var point = pos+Vector3(0.2,height*(0.4+branch*0.13),0)
			_cylinder_between(point,point+Vector3(rng.randf_range(-2.7,2.7),rng.randf_range(1,2),rng.randf_range(-2.5,2.5)),0.075,bark)
	for i in range(65):
		var pos = Vector3(rng.randf_range(-5,30),0,rng.randf_range(-23,23))
		if abs(pos.z)<10 and pos.x<9:continue
		_batch_box("graves",pos+Vector3.UP*0.45,Vector3(0.5,0.9,0.18),Vector3(rng.randf_range(-0.12,0.12),rng.randf()*PI,rng.randf_range(-0.08,0.08)),Color(0.7,0.7,0.67))
		_batch_box("graves",pos+Vector3.UP*0.93,Vector3(0.4,0.18,0.2))
	for i in range(160):
		var pos = Vector3(rng.randf_range(-16,27),0.06,rng.randf_range(-18,18))
		_batch_box("rubble",pos,Vector3(rng.randf_range(0.1,0.45),rng.randf_range(0.05,0.18),rng.randf_range(0.1,0.4)),Vector3(0,rng.randf()*TAU,rng.randf()*0.2))
	# Worn wagon ruts run out through the gate and beside the siege machines.
	for z in [-4.85,-2.75,2.15,3.85]:
		_box(Vector3(-1,0.058,z),Vector3(20,0.015,0.13),marks_material)

func _build_army() -> void:
	tower = _model("siege_tower")
	tower.position = Vector3(-4.3,0,-4.2)
	tank = _model("assault_tank")
	tank.position = Vector3(0.1,0,3.1)
	preload("res://tank-visuals.gd").new(tank)
	_solid_box(tower.position+Vector3(0,2.2,0),Vector3(4.0,4.4,3.7))
	_solid_box(tank.position+Vector3(0,1.5,0),Vector3(5.0,3.0,3.5))
	# Real crew models stand at the railings shown in the concept sheets.
	for height in [3.63,6.37]:
		for z in [-1.25,0,1.25]:
			var mage = _model("mage",tower)
			mage.position = Vector3(0.65,height,z)
			mage.scale = Vector3.ONE*0.94
			_animate(mage,0.25)
	for x in [-1.75,-0.65,0.45,1.55]:
		for z in [-1.95,1.95]:
			var crew = _model("skeleton",tank)
			crew.position = Vector3(x,1.58,z)
			crew.scale = Vector3.ONE*0.92
			_animate(crew,0.23)
	hero = CharacterBody3D.new()
	hero.collision_layer = 4
	hero.collision_mask = 1
	add_child(hero)
	hero.position = hero_goal
	var hero_model = _model("necromancer",hero)
	hero_mesh = hero_model
	hero_model.scale = Vector3.ONE*1.13
	var shape = CollisionShape3D.new()
	var capsule = CapsuleShape3D.new()
	capsule.radius = 0.32
	capsule.height = 1.8
	shape.shape = capsule
	shape.position.y = 0.9
	hero.add_child(shape)
	for i in range(9):
		var model = _model("mage" if i%4==0 else "skeleton")
		model.position = Vector3(3.9+(i%2)*0.45,0,-5+(i/2)*1.25)
		_animate(model,0.32)
		friends.append(model)
	for i in range(36 if high_quality else 20):_spawn_enemy(true,i)

func _spawn_enemy(initial: bool=false,index: int=0) -> void:
	var body = CharacterBody3D.new()
	body.collision_layer = 2
	body.collision_mask = 1
	add_child(body)
	var x = 8.5+(index%7)*1.5 if initial else rng.randf_range(20,25)
	var z = -9+(index/7)*3.1 if initial else rng.randf_range(-10,10)
	body.position = Vector3(x,0,z)
	var model = _model("zombie",body)
	model.scale = Vector3.ONE*rng.randf_range(0.96,1.16)
	_animate(model,rng.randf_range(0.75,1.0))
	for mesh in model.find_children("*","MeshInstance3D",true,false):
		mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var collision = CollisionShape3D.new()
	var capsule = CapsuleShape3D.new()
	capsule.radius = 0.28
	capsule.height = 1.55
	collision.position.y = 0.8
	collision.shape = capsule
	body.add_child(collision)
	body.rotation.y = PI
	enemies.append({"body":body,"model":model,"speed":rng.randf_range(0.55,0.85),"hp":2,"phase":rng.randf()*TAU})

func _build_camera() -> void:
	camera = Camera3D.new()
	camera.fov = 43
	camera.near = 0.1
	camera.far = 120
	add_child(camera)
	var attributes = CameraAttributesPractical.new()
	attributes.dof_blur_far_enabled = high_quality
	attributes.dof_blur_far_distance = 30
	attributes.dof_blur_far_transition = 20
	attributes.dof_blur_amount = 0.08
	camera.attributes = attributes

func _build_hud() -> void:
	var layer = CanvasLayer.new()
	add_child(layer)
	var title = Label.new()
	title.position = Vector2(27,21)
	title.text = "NECROMANCER DEFENSE"
	title.add_theme_font_size_override("font_size",24)
	title.add_theme_color_override("font_color",Color(0.86,0.82,0.71))
	title.add_theme_color_override("font_shadow_color",Color.BLACK)
	title.add_theme_constant_override("shadow_offset_x",2)
	title.add_theme_constant_override("shadow_offset_y",2)
	layer.add_child(title)
	var subtitle = Label.new()
	subtitle.position = Vector2(29,54)
	subtitle.text = "GODOT 3D VISUAL PROTOTYPE"
	subtitle.add_theme_font_size_override("font_size",11)
	subtitle.add_theme_color_override("font_color",Color(0.58,0.68,0.60))
	layer.add_child(subtitle)
	status_label = Label.new()
	status_label.position = Vector2(28,83)
	status_label.add_theme_font_size_override("font_size",13)
	status_label.add_theme_color_override("font_color",Color(0.78,0.79,0.72))
	layer.add_child(status_label)
	fps_label = Label.new()
	fps_label.position = Vector2(1110,26)
	fps_label.add_theme_font_size_override("font_size",12)
	layer.add_child(fps_label)
	var controls = Label.new()
	controls.position = Vector2(28,679)
	controls.text = "CLICK move   SPACE soul blast   R raise   1–5 views   RMB orbit   WHEEL zoom   C tour   Q quality   P pause"
	controls.add_theme_font_size_override("font_size",12)
	controls.add_theme_color_override("font_color",Color(0.69,0.71,0.67))
	layer.add_child(controls)
	if capture:
		controls.visible = false
		fps_label.visible = false

func set_view(view: int,instant: bool=false) -> void:
	selected_view = view
	match view:
		1:
			desired_position = Vector3(13,7.4,16)
			desired_target = Vector3(-1.3,3.5,-0.5)
		2:
			desired_position = tank.position+Vector3(8.1,6.6,7.3)
			desired_target = tank.position+Vector3(0.6,1.95,0)
		3:
			desired_position = tower.position+Vector3(11,9.5,-10.5)
			desired_target = tower.position+Vector3(0.4,4.5,0)
		4:
			desired_position = hero.position+Vector3(3.8,2.25,3.0)
			desired_target = hero.position+Vector3(0,1.22,0)
		5:
			desired_position = Vector3(16,24,24)
			desired_target = Vector3(0,0.3,0)
	if instant:
		camera_position = desired_position
		camera_target = desired_target
		camera.position = camera_position
		camera.look_at(camera_target)

func _process(delta: float) -> void:
	var dt = min(delta,0.08)
	if not sim_paused:
		time += dt
		_simulate(dt)
		var walking = hero.velocity.length()>0.1
		hero_mesh.position.y = abs(sin(time*6))*0.045 if walking else sin(time*1.5)*0.012
		hero_mesh.rotation.z = sin(time*6)*0.025 if walking else 0.0
	if cinematic:
		var period = fmod(time,28.0)
		var new_shot = 1 if period<6 else 2 if period<12 else 3 if period<19 else 4 if period<23 else 5
		if new_shot!=shot:
			shot = new_shot
			set_view(shot,period<0.1)
		if shot==4:
			desired_target = hero.position+Vector3(0,1.1,0)
			desired_position = hero.position+Vector3(3.8,2.3,3.1)
		elif shot==2:
			desired_position = tank.position+Vector3(8.1,6.6,7.3).rotated(Vector3.UP,sin((period-6)*0.15)*0.10)
		elif shot==3:
			desired_position = tower.position+Vector3(11,9.5,-10.5).rotated(Vector3.UP,sin((period-12)*0.15)*0.12)
	var blend = 1-exp(-dt*2)
	camera_position = camera_position.lerp(desired_position,blend)
	camera_target = camera_target.lerp(desired_target,blend)
	camera.position = camera_position
	camera.look_at(camera_target)
	if fps_label:
		fps_label.text = "Warming shaders…" if time<3 else str(Engine.get_frames_per_second())+" FPS · "+("FULL" if high_quality else "LITE")
		status_label.text = ["","The last courtyard","Bonebreaker Assault Tank","Ossuary Siege Tower","The Necromancer","Hold the line"][selected_view]
	var now = Time.get_ticks_usec()
	var elapsed_wall = (now-benchmark_start)/1000000.0
	if benchmark and elapsed_wall>5:
		if sample_start==0:sample_start = now
		else:frame_times.append((now-previous_frame)/1000.0)
	previous_frame = now
	if benchmark and sample_start>0 and now-sample_start>15000000:
		var total = 0.0
		for ms in frame_times:total+=ms
		var result = {"gpu":RenderingServer.get_video_adapter_name(),"renderer":RenderingServer.get_current_rendering_method(),"frames":frame_times.size(),"mean_frame_ms":total/max(1,frame_times.size()),"fps":1000.0/(total/max(1,frame_times.size())),"enemies":enemies.size()}
		var sorted = frame_times.duplicate()
		sorted.sort()
		result["p95_frame_ms"] = sorted[int(sorted.size()*0.95)]
		result["resolution"] = [get_viewport().get_visible_rect().size.x,get_viewport().get_visible_rect().size.y]
		result["warmup_seconds"] = 5
		result["sample_seconds"] = total/1000.0
		result["worst_frame_ms"] = sorted.back()
		FileAccess.open("res://qa/performance-"+RenderingServer.get_current_rendering_method()+".json",FileAccess.WRITE).store_string(JSON.stringify(result,"  "))
		print("BENCHMARK ",JSON.stringify(result))
		get_tree().quit()
	if capture and time>=28:get_tree().quit()

func _physics_process(delta: float) -> void:
	if sim_paused:return
	var direction = hero_goal-hero.position
	direction.y = 0
	hero.velocity = direction.normalized()*2.3 if direction.length()>0.12 else Vector3.ZERO
	if direction.length()>0.12:hero.rotation.y = lerp_angle(hero.rotation.y,-atan2(direction.z,direction.x),min(1,delta*5))
	hero.move_and_slide()
	for enemy in enemies:
		var body = enemy.body
		var target = Vector3(4.7,0,clamp(body.position.z,-5,5))
		var dir = target-body.position
		dir.y = 0
		if dir.length()>1.0:
			body.velocity = dir.normalized()*enemy.speed
			body.rotation.y = -atan2(dir.z,dir.x)
			body.move_and_slide()
		else:body.velocity = Vector3.ZERO

func _simulate(dt: float) -> void:
	spawn_clock -= dt
	if spawn_clock<=0 and enemies.size()<(36 if high_quality else 20):
		_spawn_enemy()
		spawn_clock = 1.2
	tower_clock -= dt
	tank_clock -= dt
	if tower_clock<=0 and not enemies.is_empty():
		_shoot(tower.position+Vector3(3.25,2.48,0),enemies[rng.randi_range(0,enemies.size()-1)].body.position+Vector3.UP,1)
		tower_clock = 2.7
	if tank_clock<=0 and not enemies.is_empty():
		_shoot(tank.position+Vector3(2.7,1.98,0),enemies[rng.randi_range(0,enemies.size()-1)].body.position+Vector3.UP,2)
		tank_clock = 3.3
	# Crew fire from the actual upper/lower balconies.
	if int(time*10)%39==0 and not enemies.is_empty() and bolts.size()<8:
		_shoot(tower.position+Vector3(0.9,5.05 if int(time)%2==0 else 7.79,rng.randf_range(-1,1)),enemies[0].body.position+Vector3.UP,0)
	for i in range(bolts.size()-1,-1,-1):
		var b = bolts[i]
		b.age += dt
		var k = min(1,b.age/b.duration)
		b.node.position = b.start.lerp(b.end,k)+Vector3.UP*sin(k*PI)*b.arc
		if k>=1:
			_impact(b.end,b.power)
			b.node.queue_free()
			bolts.remove_at(i)
	for i in range(effects.size()-1,-1,-1):
		var e = effects[i]
		e.age += dt
		var k = e.age/e.life
		if e.kind=="ring":e.node.scale = Vector3.ONE*(0.15+k*e.radius)
		elif e.kind=="light":e.node.light_energy = (1-k)*e.energy
		if k>=1:
			e.node.queue_free()
			effects.remove_at(i)
	for i in range(corpses.size()-1,-1,-1):
		corpses[i].age += dt
		if corpses[i].age>10:
			corpses[i].body.queue_free()
			corpses.remove_at(i)
	if cinematic:
		var phase = fmod(time,28.0)
		if phase<0.1:cinematic_raised = false
		if phase>18 and phase<19:hero_goal = Vector3(6,0,-1.3)
		if phase>20.7 and phase<21.0 and blast_ready<time:_soul_blast()
		if phase>22.2 and not cinematic_raised:
			_raise()
			cinematic_raised = true

func _sphere(radius: float,mat: Material) -> MeshInstance3D:
	var node = MeshInstance3D.new()
	var mesh = SphereMesh.new()
	mesh.radius = radius
	mesh.height = radius*2
	mesh.radial_segments = 12
	mesh.rings = 6
	node.mesh = mesh
	node.material_override = mat
	return node

func _shoot(start: Vector3,end: Vector3,power: int) -> void:
	var node = _sphere(0.08 if power==0 else 0.18,purple if power!=0 else green)
	add_child(node)
	node.position = start
	bolts.append({"node":node,"start":start,"end":end,"duration":0.7+start.distance_to(end)*0.018,"age":0.0,"arc":0.25 if power==0 else 0.9,"power":power})
	var flash = _light(start,Color(0.54,0.31,0.82),1.9,4)
	effects.append({"node":flash,"kind":"light","age":0.0,"life":0.18,"energy":1.9})

func _ring(pos: Vector3,radius: float,mat: Material,life: float=0.6) -> void:
	var node = MeshInstance3D.new()
	var mesh = TorusMesh.new()
	mesh.inner_radius = 0.94
	mesh.outer_radius = 1.0
	mesh.rings = 40
	mesh.ring_segments = 8
	node.mesh = mesh
	node.material_override = mat
	add_child(node)
	node.position = pos+Vector3.UP*0.05
	node.scale = Vector3.ONE*0.15
	effects.append({"node":node,"kind":"ring","age":0.0,"life":life,"radius":radius})

func _impact(pos: Vector3,power: int) -> void:
	_sparks(pos+Vector3.UP*0.6,purple,24)
	_ring(Vector3(pos.x,0,pos.z),1.2 if power==0 else 2.5,purple,0.55)
	var hits = []
	for enemy in enemies:
		if enemy.body.position.distance_to(pos)<(1.2 if power==0 else 2.6):hits.append(enemy)
	for enemy in hits:
		enemy.hp -= 1 if power==0 else 2
		if enemy.hp<=0:_kill(enemy,pos,2.7 if power==0 else 5.2)

func _kill(enemy: Dictionary,origin: Vector3,force: float) -> void:
	if not enemies.has(enemy):return
	var old_body = enemy.body
	var model = enemy.model
	var pos = old_body.global_position
	var rot = old_body.global_rotation
	for player in model.find_children("*","AnimationPlayer",true,false):player.stop()
	model.reparent(self)
	var body = RigidBody3D.new()
	body.mass = 36
	body.collision_layer = 8
	body.collision_mask = 1
	body.continuous_cd = true
	body.angular_damp = 1.5
	body.linear_damp = 0.5
	var shape = CollisionShape3D.new()
	var capsule = CapsuleShape3D.new()
	capsule.radius = 0.23
	capsule.height = 1.4
	shape.shape = capsule
	body.add_child(shape)
	add_child(body)
	body.global_position = pos+Vector3.UP*0.8
	model.reparent(body)
	model.position = Vector3(0,-0.8,0)
	model.rotation = Vector3.ZERO
	body.rotation = rot
	var dir = (pos-origin).normalized()
	if dir.length()<0.2:dir = Vector3(1,0,0)
	body.apply_central_impulse((dir*force+Vector3.UP*2.7)*body.mass)
	body.apply_torque_impulse(Vector3(rng.randf_range(-10,10),rng.randf_range(-5,5),rng.randf_range(-12,12)))
	corpses.append({"body":body,"age":0.0})
	old_body.queue_free()
	enemies.erase(enemy)
	corpse_count += 1

func _soul_blast() -> void:
	if sim_paused:return
	if time<blast_ready:return
	blast_ready = time+3.8
	_ring(hero.position,5.8,green,0.8)
	_sparks(hero.position+Vector3.UP,green,70)
	var flash = _light(hero.position+Vector3.UP,Color(0.51,0.82,0.39),2.6,9)
	effects.append({"node":flash,"kind":"light","age":0.0,"life":0.8,"energy":2.6})
	var hits = []
	for enemy in enemies:
		if enemy.body.position.distance_to(hero.position)<6:hits.append(enemy)
	for enemy in hits:_kill(enemy,hero.position,5.6)

func _raise() -> void:
	if sim_paused:return
	var count = min(5,min(corpses.size(),max(0,24-friends.size())))
	for i in range(count):
		var c = corpses.pop_back()
		var pos = c.body.position
		c.body.queue_free()
		var model = _model("skeleton")
		model.position = Vector3(pos.x,-1.6,pos.z)
		_animate(model,0.25)
		create_tween().tween_property(model,"position:y",0.0,0.9)
		_ring(Vector3(pos.x,0,pos.z),1.1,green,1.1)
		_sparks(Vector3(pos.x,0.4,pos.z),green,18)
		friends.append(model)

func _sparks(pos: Vector3,mat: Material,count: int) -> void:
	var particles = CPUParticles3D.new()
	particles.amount = count
	particles.lifetime = 1.2
	particles.one_shot = true
	particles.explosiveness = 1.0
	particles.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	particles.emission_sphere_radius = 0.3
	particles.direction = Vector3.UP
	particles.spread = 65
	particles.initial_velocity_min = 1.5
	particles.initial_velocity_max = 4.5
	particles.gravity = Vector3(0,-2.5,0)
	particles.scale_amount_min = 0.025
	particles.scale_amount_max = 0.065
	var mesh = SphereMesh.new()
	mesh.radial_segments = 6
	mesh.rings = 3
	mesh.material = mat
	particles.mesh = mesh
	add_child(particles)
	particles.position = pos
	particles.emitting = true
	get_tree().create_timer(1.6).timeout.connect(particles.queue_free)

func _run_qa() -> void:
	# Exercise native movement, impulse deaths, resurrection and paused orders.
	await get_tree().process_frame
	var before = hero.position
	hero_goal = before+Vector3(0,0,2)
	for i in range(50):await get_tree().physics_frame
	assert(hero.position.distance_to(before)>0.4,"Hero must move through native physics")
	var target = enemies[0]
	target.body.position = hero.position+Vector3(2,0,0)
	_soul_blast()
	assert(not enemies.has(target),"Soul blast must kill nearby enemy")
	assert(not corpses.is_empty(),"Death must create native rigid-body corpse")
	var old_friends = friends.size()
	_raise()
	assert(friends.size()>old_friends,"Raise must create a friendly model")
	sim_paused = true
	before = hero.position
	hero_goal = before+Vector3(0,0,2)
	for i in range(8):await get_tree().physics_frame
	assert(hero.position.distance_to(before)<0.02,"Pause must stop movement")
	sim_paused = false
	for i in range(20):await get_tree().physics_frame
	assert(hero.position.distance_to(before)>0.1,"Orders issued while paused must execute on resume")
	for view in range(1,6):
		set_view(view,true)
		assert(camera.position.is_finite())
	print("QA_PASS movement blast physics resurrection paused_orders five_cameras")
	get_tree().quit()

func _apply_quality() -> void:
	if not environment:return
	var supported = RenderingServer.get_current_rendering_method()!="gl_compatibility"
	environment.ssao_enabled = high_quality and supported
	environment.ssao_radius = 0.85
	environment.ssao_intensity = 1.45
	environment.glow_enabled = high_quality and supported
	environment.glow_intensity = 0.55
	environment.glow_strength = 0.65
	get_viewport().msaa_3d = Viewport.MSAA_2X if high_quality else Viewport.MSAA_DISABLED

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_ESCAPE:get_tree().quit()
			KEY_1,KEY_2,KEY_3,KEY_4,KEY_5:
				cinematic = false
				set_view(event.keycode-KEY_0)
			KEY_C:cinematic = not cinematic
			KEY_SPACE:_soul_blast()
			KEY_R:_raise()
			KEY_Q:
				high_quality = not high_quality
				_apply_quality()
			KEY_P:
				sim_paused = not sim_paused
				for anim in animations:
					if is_instance_valid(anim[0]):anim[0].speed_scale = 0 if sim_paused else anim[1]
				for corpse in corpses:corpse.body.freeze = sim_paused
	if event is InputEventMouseButton:
		if event.button_index==MOUSE_BUTTON_RIGHT:orbiting = event.pressed
		if event.pressed and event.button_index in [MOUSE_BUTTON_WHEEL_UP,MOUSE_BUTTON_WHEEL_DOWN]:
			cinematic = false
			var direction = 0.9 if event.button_index==MOUSE_BUTTON_WHEEL_UP else 1.1
			desired_position = desired_target+(desired_position-desired_target)*direction
		if event.pressed and event.button_index==MOUSE_BUTTON_LEFT:
			var origin = camera.project_ray_origin(event.position)
			var direction = camera.project_ray_normal(event.position)
			var point = Plane(Vector3.UP,0).intersects_ray(origin,direction)
			if point!=null:hero_goal = Vector3(clamp(point.x,-9,25),0,clamp(point.z,-13,13))
	if event is InputEventMouseMotion and orbiting:
		cinematic = false
		var offset = desired_position-desired_target
		offset = offset.rotated(Vector3.UP,-event.relative.x*0.006)
		var right = Vector3.UP.cross(offset).normalized()
		var pitched = offset.rotated(right,-event.relative.y*0.003)
		if pitched.y>0.8:offset = pitched
		desired_position = desired_target+offset

func _save_still() -> void:
	for i in range(12):await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png("res://qa/view"+str(selected_view)+".png")
	print("STILL_SAVED view=",selected_view)
	get_tree().quit()

func _save_gallery() -> void:
	for view in [2,3,4,1,5]:
		set_view(view,true)
		for i in range(12):await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png("res://qa/view"+str(view)+".png")
		print("GALLERY_SAVED ",view)
	get_tree().quit()
