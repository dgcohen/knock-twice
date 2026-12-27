import ExpoModulesCore

// iOS asks the app's outermost view controller whether the picture may turn, so
// the app needs one of its own to answer. There are two ways to say no:
//
//   iPadOS 26 and later   prefersInterfaceOrientationLocked. The system honors it
//                         while the app fills the screen, not in a smaller window.
//   everything else       allow only the orientation the picture has right now.
//                         Older iPads also need UIRequiresFullScreen (app.json).
final class RotationLockViewController: ExpoRootViewController {
  static weak var current: RotationLockViewController?

  private var held: UIInterfaceOrientationMask? {
    didSet {
      if #available(iOS 26.0, *) {
        setNeedsUpdateOfPrefersInterfaceOrientationLocked()
      }
      setNeedsUpdateOfSupportedInterfaceOrientations()
    }
  }

  override func viewDidLoad() {
    super.viewDidLoad()
    Self.current = self
  }

  func setLocked(_ on: Bool) {
    switch on ? view.window?.windowScene?.interfaceOrientation : nil {
    case .portrait: held = .portrait
    case .portraitUpsideDown: held = .portraitUpsideDown
    case .landscapeLeft: held = .landscapeLeft
    case .landscapeRight: held = .landscapeRight
    default: held = nil
    }
  }

  @available(iOS 26.0, *)
  override var prefersInterfaceOrientationLocked: Bool {
    held != nil
  }

  override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
    if #available(iOS 26.0, *), traitCollection.userInterfaceIdiom == .pad {
      return super.supportedInterfaceOrientations
    }
    return held ?? super.supportedInterfaceOrientations
  }
}

public class RotationLockReactDelegateHandler: ExpoReactDelegateHandler {
  public override func createRootViewController() -> UIViewController? {
    RotationLockViewController()
  }
}

public class RotationLockModule: Module {
  public func definition() -> ModuleDefinition {
    Name("RotationLock")

    AsyncFunction("setLocked") { (on: Bool) in
      RotationLockViewController.current?.setLocked(on)
    }
    .runOnQueue(.main)
  }
}
