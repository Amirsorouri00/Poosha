Pod::Spec.new do |s|
  s.name           = 'PooshaLift'
  s.version        = '0.1.0'
  s.summary        = "Apple's on-device subject lift (Vision) for clothing photos"
  s.description    = "Cuts the garment out of a photo with VNGenerateForegroundInstanceMaskRequest, on the phone."
  s.license        = 'MIT'
  s.author         = 'Poosha'
  s.homepage       = 'https://github.com/Amirsorouri00/Poosha'
  s.platforms      = { :ios => '17.0' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES', 'SWIFT_COMPILATION_MODE' => 'wholemodule' }
end
