"""expo-modules-jsi: Swift 6.2 "sending 'slot' risks causing data races" hatasini gider.
Isaretciyi sayi olarak tasir, aktor sinirinin icinde yeniden olusturur."""
p = "node_modules/expo-modules-jsi/apple/Sources/ExpoModulesJSI/Runtime/Values/JavaScriptObject.swift"
s = open(p).read()
old = """    try runtime._withUnsafeGuaranteedRef { runtime in
      try JavaScriptActor.assumeIsolated {
        try encode(JavaScriptValue.Slot(slot), runtime)
      }
    }"""
new = """    let slotAddress = UInt(bitPattern: slot)
    try runtime._withUnsafeGuaranteedRef { runtime in
      try JavaScriptActor.assumeIsolated {
        let slotPointer = UnsafeMutablePointer<facebook.jsi.Value>(bitPattern: slotAddress)!
        try encode(JavaScriptValue.Slot(slotPointer), runtime)
      }
    }"""
if new in s:
    print("yama zaten uygulanmis")
else:
    assert old in s, "yama yeri bulunamadi"
    open(p, "w").write(s.replace(old, new))
    print("yama uygulandi")
