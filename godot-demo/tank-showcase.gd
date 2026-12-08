extends Node3D
## The actual game asset under neutral inspection lighting. No image-plane model substitutes.
var model: Node3D
var camera: Camera3D
var env: Environment
var crew: Node3D
var tracks: Array = []
var wheels: Array = []
var barrel: Node3D
var barrel_home := Vector3.ZERO
var flash: OmniLight3D
var moving := true
var driving := false
var ground_distance := 0.0
var mark_distance := 0.0
var marks: Array = []
var visuals
var orbit := false
var dragging := false
var azimuth := 0.80
var elevation := 0.43
var distance := 11.8
var focus := Vector3(0,1.65,0)
var elapsed := 0.0
var travel := 0.0
var recoil := 0.0
var full := false
var capture := false
var benchmark := false
var fps: Label
var start_usec := 0
var last_usec := 0
var samples: Array = []
var sample_start := 0
var warrior: Node3D
var warrior_mode := false
var title_label: Label
var subtitle_label: Label
var sword_guard: Node3D
var detail_kind := ""
var detail_capture := false
var weapon_fill: DirectionalLight3D
const PERIMETER := 8.0+TAU*0.48

func _ready() -> void:
	var args = OS.get_cmdline_user_args()
	detail_capture = args.has("--detail-capture")
	capture = args.has("--capture") or detail_capture
	benchmark = args.has("--benchmark")
	full = RenderingServer.get_current_rendering_method() != "gl_compatibility"
	_build_stage()
	model = load("res://assets/assault_tank.glb").instantiate()
	add_child(model)
	for node in model.find_children("*","Node3D",true,false):
		if node.name.begins_with("Track_"):
			var bits = str(node.name).split("_")
			tracks.append({"node":node,"i":int(bits[2]),"side":-1.0 if bits[1]=="L" else 1.0})
		if node.name.begins_with("Wheel_"):wheels.append({"node":node,"basis":node.basis})
		if node.name=="RecoilBarrel":barrel = node
	assert(tracks.size()==96,"The tank must have two complete 48-shoe tracks")
	assert(barrel!=null,"The cannon barrel must remain a separate animated part")
	barrel_home = barrel.position
	visuals = preload("res://tank-visuals.gd").new(model)
	_build_crew()
	_build_ui()
	if args.has("--detail") or capture:_detail_view()
	if args.has("--warrior"):_show_warrior()
	if args.has("--hands"):_show_hands(false)
	if args.has("--shield-hand"):_show_hands(true)
	if args.has("--sword"):_show_sword()
	if args.has("--spear"):_show_spear()
	if args.has("--rear"):azimuth = 2.5
	if args.has("--front"):azimuth = 0.04
	if args.has("--still"):call_deferred("_still")
	if args.has("--gallery"):call_deferred("_gallery")
	if args.has("--qa"):call_deferred("_qa")
	start_usec = Time.get_ticks_usec()
	last_usec = start_usec
	print("TANK_READY tracks=",tracks.size()," wheels=",wheels.size()," renderer=",RenderingServer.get_current_rendering_method())

func _mat(color: Color,rough: float=0.9) -> StandardMaterial3D:
	var mat = StandardMaterial3D.new()
	mat.albedo_color = color
	mat.roughness = rough
	return mat

func _build_stage() -> void:
	get_viewport().msaa_3d = Viewport.MSAA_2X if full else Viewport.MSAA_DISABLED
	var world = WorldEnvironment.new()
	env = Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.16,0.17,0.18)
	var sky = Sky.new()
	var sky_mat = ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color(0.12,0.14,0.18)
	sky_mat.sky_horizon_color = Color(0.34,0.35,0.37)
	sky_mat.ground_bottom_color = Color(0.07,0.065,0.06)
	sky_mat.ground_horizon_color = Color(0.16,0.16,0.17)
	sky.sky_material = sky_mat
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	env.ambient_light_energy = 0.40
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 0.95
	env.ssao_enabled = full
	env.ssao_radius = 0.6
	env.ssao_intensity = 1.2
	env.glow_enabled = full
	env.glow_intensity = 0.25
	world.environment = env
	add_child(world)
	for spec in [[Vector3(-49,-32,0),Color(0.95,0.94,0.90),1.7,true],[Vector3(-32,143,0),Color(0.68,0.76,0.91),1.2,false],[Vector3(-15,50,0),Color(0.75,0.77,0.81),0.4,false]]:
		var light = DirectionalLight3D.new()
		light.rotation_degrees = spec[0]
		light.light_color = spec[1]
		light.light_energy = spec[2]
		light.shadow_enabled = spec[3]
		light.directional_shadow_max_distance = 30
		light.shadow_blur = 2.5
		add_child(light)
	weapon_fill = DirectionalLight3D.new()
	weapon_fill.rotation_degrees = Vector3(30,90,0)
	weapon_fill.light_color = Color(0.75,0.81,0.92)
	weapon_fill.light_energy = 0.55
	weapon_fill.shadow_enabled = false
	weapon_fill.visible = false
	add_child(weapon_fill)
	var ground = MeshInstance3D.new()
	var plane = PlaneMesh.new()
	plane.size = Vector2(200,200)
	ground.mesh = plane
	ground.material_override = _mat(Color(0.035,0.034,0.033))
	add_child(ground)
	# Discreet stones give the machine a scale reference without competing with it.
	var random = RandomNumberGenerator.new()
	random.seed = 44
	for i in range(35):
		var rock = MeshInstance3D.new()
		var shape = SphereMesh.new()
		shape.radial_segments = 6
		shape.rings = 3
		shape.radius = 0.08
		shape.height = 0.1
		rock.mesh = shape
		rock.material_override = _mat(Color(0.14,0.13,0.12))
		rock.position = Vector3(random.randf_range(-6,6),0.01,random.randf_range(-5,5))
		add_child(rock)
	camera = Camera3D.new()
	camera.fov = 39
	camera.near = 0.1
	camera.far = 250
	add_child(camera)
	flash = OmniLight3D.new()
	flash.position = Vector3(2.45,1.94,0)
	flash.light_color = Color(0.60,0.28,1.0)
	flash.omni_range = 5
	flash.light_energy = 0
	add_child(flash)

func _build_crew() -> void:
	crew = Node3D.new()
	model.add_child(crew)
	var index = 0
	for x in [-1.75,-0.65,0.45,1.55]:
		for side in [-1,1]:
			preload("res://tank-visuals.gd").make_crew(crew,x,side,index)
		index += 1

func _build_ui() -> void:
	var layer = CanvasLayer.new()
	add_child(layer)
	var title = Label.new()
	title_label = title
	title.position = Vector2(30,25)
	title.text = "BONEBREAKER"
	title.add_theme_font_size_override("font_size",27)
	title.add_theme_color_override("font_color",Color(0.85,0.80,0.69))
	layer.add_child(title)
	var subtitle = Label.new()
	subtitle_label = subtitle
	subtitle.position = Vector2(32,62)
	subtitle.text = "ASSAULT TANK  /  NATIVE GODOT ART REVIEW"
	subtitle.add_theme_font_size_override("font_size",11)
	subtitle.add_theme_color_override("font_color",Color(0.57,0.56,0.54))
	layer.add_child(subtitle)
	fps = Label.new()
	fps.position = Vector2(1085,31)
	fps.add_theme_font_size_override("font_size",12)
	layer.add_child(fps)
	var controls = Label.new()
	controls.position = Vector2(30,680)
	controls.text = "DRAG orbit   WHEEL zoom   SPACE animate   M drive   F fire   C crew   A turntable   1–9 views   B battle"
	controls.add_theme_font_size_override("font_size",12)
	controls.add_theme_color_override("font_color",Color(0.65,0.63,0.59))
	layer.add_child(controls)
	if capture or OS.get_cmdline_user_args().has("--still") or OS.get_cmdline_user_args().has("--gallery"):
		fps.hide()
		controls.hide()

func _process(delta: float) -> void:
	var dt = min(delta,0.1)
	elapsed += dt
	if moving and not warrior_mode:
		travel += dt*0.75
		_update_tracks()
		for wheel in wheels:wheel.node.basis = Basis(Vector3.FORWARD,travel/0.49)*wheel.basis
		if driving:
			ground_distance += dt*0.75
			model.position.x = ground_distance
			model.position.y = sin(travel*9)*0.009
			focus.x = ground_distance
			flash.position.x = ground_distance+2.45
			if ground_distance-mark_distance>0.28:
				_stamp_tracks()
				mark_distance = ground_distance
	if orbit:azimuth += dt*0.13
	if capture:
		if detail_capture:
			if elapsed<6:
				if detail_kind!="warrior":_show_warrior()
				azimuth = 0.55+elapsed*0.06
			elif elapsed<12:
				if detail_kind!="hands":_show_hands(false)
				azimuth = -0.65+(elapsed-6)*0.04
			elif elapsed<20:
				if detail_kind!="sword":_show_sword()
				azimuth = 0.65+(elapsed-12)*0.035
			elif elapsed<26:
				if detail_kind!="spear":_show_spear()
				azimuth = 0.35+(elapsed-20)*0.04
			else:
				if detail_kind!="shield-hand":_show_hands(true)
				azimuth = -0.65+(elapsed-26)*0.04
		elif elapsed<20:
			azimuth = 0.45+elapsed*0.10
			driving = elapsed>8
		else:
			if elapsed<23:
				if detail_kind!="warrior":_show_warrior()
				azimuth = 0.5+(elapsed-20)*0.15
			elif elapsed<25.5:
				if detail_kind!="hands":_show_hands(false)
				azimuth = -0.65+(elapsed-23)*0.08
			else:
				if detail_kind!="sword":_show_sword()
				azimuth = 0.65+(elapsed-25.5)*0.08
		if elapsed>8 and elapsed<8.1:_fire()
		if elapsed>18 and elapsed<18.1:_fire()
		if elapsed>=(32 if detail_capture else 28):get_tree().quit()
	if warrior_mode and warrior:
		for player in warrior.find_children("*","AnimationPlayer",true,false):player.speed_scale = 1.0 if moving else 0.0
	weapon_fill.visible = detail_kind=="sword"
	recoil = max(0,recoil-dt*2.5)
	barrel.position = barrel_home+Vector3(-sin(recoil*PI)*0.18,0,0)
	flash.light_energy = max(0,(recoil-.55)*6)
	camera.position = focus+Vector3(cos(azimuth)*cos(elevation),sin(elevation),sin(azimuth)*cos(elevation))*distance
	camera.look_at(focus)
	fps.text = "Warming…" if elapsed<3 else str(Engine.get_frames_per_second())+" FPS / "+("FULL" if full else "LITE")
	var now = Time.get_ticks_usec()
	var wall = (now-start_usec)/1000000.0
	if benchmark and wall>5:
		if sample_start==0:sample_start = now
		else:samples.append((now-last_usec)/1000.0)
	last_usec = now
	if benchmark and sample_start>0 and now-sample_start>15000000:
		var total = 0.0
		for value in samples:total += value
		samples.sort()
		var result = {"gpu":RenderingServer.get_video_adapter_name(),"renderer":RenderingServer.get_current_rendering_method(),"scene":"tank-showcase","fps":samples.size()*1000.0/total,"mean_frame_ms":total/samples.size(),"p95_frame_ms":samples[int(samples.size()*0.95)],"frames":samples.size(),"crew":8,"resolution":[1280,720]}
		result["sample_seconds"] = total/1000.0
		result["worst_frame_ms"] = samples.back()
		FileAccess.open("res://qa/tank-performance-"+RenderingServer.get_current_rendering_method()+".json",FileAccess.WRITE).store_string(JSON.stringify(result,"  "))
		print("BENCHMARK ",JSON.stringify(result))
		get_tree().quit()

func _update_tracks() -> void:
	for item in tracks:
		var d = fposmod(item.i/48.0*PERIMETER+travel,PERIMETER)
		var x: float
		var z: float
		var angle: float
		if d<4:
			x = -2+d
			z = 1.12
			angle = 0
		elif d<4+PI*0.48:
			var a = PI/2-(d-4)/0.48
			x = 2+0.48*cos(a)
			z = 0.64+0.48*sin(a)
			angle = PI/2-a
		elif d<8+PI*0.48:
			x = 2-(d-4-PI*0.48)
			z = 0.16
			angle = PI
		else:
			var a = -PI/2-(d-8-PI*0.48)/0.48
			x = -2+0.48*cos(a)
			z = 0.64+0.48*sin(a)
			angle = PI/2-a
		item.node.position = Vector3(x,z,-item.side*1.78)
		item.node.rotation = Vector3(0,0,-angle)
	visuals.sync()

func _fire() -> void:
	recoil = 1.0

func _detail_view() -> void:
	_restore_tank()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 6.1
	azimuth = 0.8
	elevation = 0.43
	distance = 14

func _restore_tank() -> void:
	detail_kind = ""
	warrior_mode = false
	model.visible = true
	if warrior:warrior.hide()
	if sword_guard:sword_guard.hide()
	focus = Vector3(ground_distance,1.65,0)
	if title_label:title_label.text = "BONEBREAKER"
	if subtitle_label:subtitle_label.text = "ASSAULT TANK / NATIVE GODOT ART REVIEW"

func _show_warrior() -> void:
	detail_kind = "warrior"
	if sword_guard:sword_guard.hide()
	if not warrior:
		warrior = load("res://assets/skeleton.glb").instantiate()
		add_child(warrior)
		warrior.position = Vector3(0,0,8)
		for player in warrior.find_children("*","AnimationPlayer",true,false):
			for name in player.get_animation_list():
				if "Walk" in name:
					player.get_animation(name).loop_mode = Animation.LOOP_LINEAR
					player.play(name)
	warrior.show()
	warrior_mode = true
	model.hide()
	driving = false
	moving = true
	focus = Vector3(0,1.10,8)
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 2.65
	azimuth = 0.72
	elevation = 0.10
	distance = 5
	title_label.text = "OSSUARY GUARD"
	subtitle_label.text = "ARMOURED SKELETON / NATIVE GODOT ART REVIEW"

func _show_hands(shield_hand: bool) -> void:
	_show_warrior()
	moving = false
	for player in warrior.find_children("*","AnimationPlayer",true,false):
		player.seek(0,true)
		player.speed_scale = 0
	detail_kind = "shield-hand" if shield_hand else "hands"
	focus = Vector3(0.20,1.02,8.32) if shield_hand else Vector3(0.28,1.13,7.75)
	camera.size = 0.36
	azimuth = -0.65
	elevation = 0.20
	title_label.text = "SHIELD GRIP" if shield_hand else "SKELETAL HAND"
	subtitle_label.text = "PALM / FINGERS / OPPOSABLE THUMB"

func _show_sword() -> void:
	if not sword_guard:
		sword_guard = load("res://assets/tank/armoured-crew.glb").instantiate()
		add_child(sword_guard)
		for pose in sword_guard.find_children("CrewPose*","Node3D",true,false):pose.visible = str(pose.name)=="CrewPose2"
		sword_guard.position = Vector3(0,0,8)
	if warrior:warrior.hide()
	model.hide()
	sword_guard.show()
	warrior_mode = true
	detail_kind = "sword"
	driving = false
	moving = false
	focus = Vector3(0.57,1.57,7.75)
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 1.15
	azimuth = 0.65
	elevation = 0.12
	distance = 5
	title_label.text = "OSSUARY BLADE"
	subtitle_label.text = "FULLER / HONED EDGES / WRAPPED HILT"

func _show_spear() -> void:
	_show_hands(false)
	detail_kind = "spear"
	focus = Vector3(0.55,2.10,7.75)
	camera.size = 0.60
	azimuth = 0.35
	elevation = 0.12
	title_label.text = "OSSUARY SPEAR"
	subtitle_label.text = "FORGED HEAD / PINNED SOCKET / ASH SHAFT"

func _stamp_tracks() -> void:
	for side in [-1,1]:
		var stamp = MeshInstance3D.new()
		var shape = BoxMesh.new()
		shape.size = Vector3(0.19,0.007,0.78)
		stamp.mesh = shape
		stamp.material_override = _mat(Color(0.047,0.040,0.032))
		stamp.position = Vector3(ground_distance-2.1,0.004,side*1.78)
		add_child(stamp)
		marks.append(stamp)
	while marks.size()>120:marks.pop_front().queue_free()

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		if event.button_index in [MOUSE_BUTTON_LEFT,MOUSE_BUTTON_RIGHT]:dragging = event.pressed
		if event.pressed and event.button_index==MOUSE_BUTTON_WHEEL_UP:
			if camera.projection==Camera3D.PROJECTION_ORTHOGONAL:camera.size = max(3.5,camera.size*0.9)
			else:distance = max(4,distance*0.9)
		if event.pressed and event.button_index==MOUSE_BUTTON_WHEEL_DOWN:
			if camera.projection==Camera3D.PROJECTION_ORTHOGONAL:camera.size = min(15,camera.size*1.1)
			else:distance = min(22,distance*1.1)
	if event is InputEventMouseMotion and dragging:
		azimuth -= event.relative.x*0.007
		elevation = clamp(elevation+event.relative.y*0.004,0.06,1.2)
	if event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_ESCAPE:get_tree().quit()
			KEY_SPACE:moving = not moving
			KEY_M:driving = not driving
			KEY_A:orbit = not orbit
			KEY_F:_fire()
			KEY_C:crew.visible = not crew.visible
			KEY_1:_restore_tank();camera.projection = Camera3D.PROJECTION_PERSPECTIVE;azimuth = 0.80;elevation = 0.43;distance = 11.8
			KEY_2:_restore_tank();camera.projection = Camera3D.PROJECTION_PERSPECTIVE;azimuth = 0.02;elevation = 0.22;distance = 11.8
			KEY_3:_restore_tank();camera.projection = Camera3D.PROJECTION_PERSPECTIVE;azimuth = 2.5;elevation = 0.50;distance = 11.8
			KEY_4:_detail_view()
			KEY_5:_show_warrior()
			KEY_6:_show_hands(false)
			KEY_7:_show_sword()
			KEY_8:_show_hands(true)
			KEY_9:_show_spear()
			KEY_B:get_tree().change_scene_to_file("res://main.tscn")

func _still() -> void:
	for i in range(24):await RenderingServer.frame_post_draw
	var name = detail_kind if detail_kind!="" else "detail" if OS.get_cmdline_user_args().has("--detail") else "rear" if OS.get_cmdline_user_args().has("--rear") else "front" if OS.get_cmdline_user_args().has("--front") else "hero"
	get_viewport().get_texture().get_image().save_png("res://qa/tank-"+name+".png")
	print("TANK_STILL ",name)
	get_tree().quit()

func _qa() -> void:
	await get_tree().process_frame
	assert(tracks.size()==96 and wheels.size()==12)
	assert(visuals.batches.size()>0 and visuals.batches.size()<=4,"Repeated tracks must be instanced")
	var old_position = tracks[0].node.position
	var before_instance = visuals.batches[0].multimesh.get_instance_transform(0)
	travel += 0.5
	_update_tracks()
	assert(tracks[0].node.position.distance_to(old_position)>0.1)
	# The dummy headless renderer returns an identity transform for GPU instances.
	# Check the rendered instance buffer in the native GPU run as well as the source hierarchy.
	if DisplayServer.get_name()!="headless":
		assert(visuals.batches[0].multimesh.get_instance_transform(0).origin.distance_to(before_instance.origin)>0.1)
	_fire()
	assert(recoil==1.0)
	driving = true
	_process(0.05)
	assert(model.position.x>0 and crew.get_parent()==model,"Crew must travel with the hull")
	_show_warrior()
	var rigs = warrior.find_children("*","Skeleton3D",true,false)
	assert(rigs.size()==1 and rigs[0].get_bone_count()>=17,"The skeleton must have a real articulation rig")
	var thigh = -1
	for i in range(rigs[0].get_bone_count()):
		if str(rigs[0].get_bone_name(i)).begins_with("Thigh"):thigh = i;break
	assert(thigh>=0)
	var before_rotation = rigs[0].get_bone_pose_rotation(thigh)
	var players = warrior.find_children("*","AnimationPlayer",true,false)
	assert(not players.is_empty())
	players[0].advance(0.31)
	assert(before_rotation.angle_to(rigs[0].get_bone_pose_rotation(thigh))>0.01,"Walking must articulate the skeleton joints")
	assert(not model.visible and warrior.visible)
	_show_hands(false)
	assert(not moving and detail_kind=="hands")
	_show_sword()
	assert(sword_guard.visible and not warrior.visible)
	_show_hands(true)
	assert(warrior.visible and not sword_guard.visible and detail_kind=="shield-hand")
	_show_spear()
	assert(warrior.visible and detail_kind=="spear")
	_restore_tank()
	assert(model.visible and not warrior.visible)
	print("TANK_QA_PASS tracks wheels instancing recoil drive four_crew_poses skeleton_rig walking_joints")
	get_tree().quit()

func _gallery() -> void:
	for spec in [["hero",0.80,0.43],["front",0.02,0.22],["rear",2.5,0.50]]:
		azimuth = spec[1]
		elevation = spec[2]
		for i in range(24):await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png("res://qa/tank-"+spec[0]+".png")
		print("TANK_GALLERY ",spec[0])
	get_tree().quit()
