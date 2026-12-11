import Foundation
import Python

/// Embeds CPython (BeeWare Python.xcframework) and starts AGY-Tavern's
/// stdlib-only HTTP server on 127.0.0.1 in a background thread.
/// Data lives in Documents/agy_tavern_home so upgrades never lose saves.
enum PythonServer {
    private static var started = false
    private(set) static var port: Int = 0
    private(set) static var lastError: String?

    static func start() -> Int {
        if started { return port }
        started = true
        guard let resourceURL = Bundle.main.resourceURL else {
            lastError = "找不到 App 资源目录"; return 0
        }
        let agyDir = resourceURL.appendingPathComponent("agy").path
        let pythonHome = resourceURL.appendingPathComponent("python-home").path
        let docs = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let home = docs.appendingPathComponent("agy_tavern_home").path
        try? FileManager.default.createDirectory(atPath: home, withIntermediateDirectories: true)

        setenv("PYTHONHOME", pythonHome, 1)
        setenv("PYTHONPATH", agyDir, 1)
        setenv("PYTHONDONTWRITEBYTECODE", "1", 1)
        setenv("PYTHONIOENCODING", "utf-8", 1)
        setenv("AGY_TAVERN_DATA_ROOT", home, 1)
        setenv("HOME", docs.path, 1)

        Py_Initialize()
        guard Py_IsInitialized() != 0 else { lastError = "Python 初始化失败"; return 0 }

        guard let module = PyImport_ImportModule("ios_entry") else {
            lastError = "导入 ios_entry 失败: \(pythonError())"; return 0
        }
        defer { Py_DecRef(module) }
        guard let result = PyObject_CallMethod(module, "start_server", "ss", home, agyDir) else {
            lastError = "启动酒馆服务失败: \(pythonError())"; return 0
        }
        defer { Py_DecRef(result) }
        port = Int(PyLong_AsLong(result))
        if port <= 0 { lastError = "酒馆服务未返回端口" }
        // Release the GIL for the app's lifetime so the Python HTTP
        // server thread can serve requests while the UI runs.
        _ = PyEval_SaveThread()
        return port
    }

    private static func pythonError() -> String {
        var type: UnsafeMutablePointer<PyObject>? = nil
        var value: UnsafeMutablePointer<PyObject>? = nil
        var tb: UnsafeMutablePointer<PyObject>? = nil
        PyErr_Fetch(&type, &value, &tb)
        guard let value else { return "unknown" }
        defer { Py_DecRef(value); if let type { Py_DecRef(type) }; if let tb { Py_DecRef(tb) } }
        guard let str = PyObject_Str(value) else { return "unknown" }
        defer { Py_DecRef(str) }
        if let cstr = PyUnicode_AsUTF8(str) { return String(cString: cstr) }
        return "unknown"
    }
}
