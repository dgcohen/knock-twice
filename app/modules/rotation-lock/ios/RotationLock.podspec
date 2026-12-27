Pod::Spec.new do |s|
  s.name           = 'RotationLock'
  s.version        = '1.0.0'
  s.summary        = 'Holds the screen in its current orientation'
  s.license        = 'UNLICENSED'
  s.author         = 'Knock Twice'
  s.homepage       = 'https://github.com/dgcohen/knock-twice'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files   = '**/*.swift'
end
