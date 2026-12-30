using System.IO;
using UnityEngine;

/// <summary>Walking: WASD, mouse, Shift to run. N night, R rain, M sound, P picture, Esc frees the mouse.</summary>
[RequireComponent(typeof(CharacterController))]
public class ShibuyaWalker : MonoBehaviour
{
    public Camera eyes; public ShibuyaCity city; public float walk = 1.5f, run = 4.2f, mouse = 1.6f; float pitch, fall, step; Vector3 pace; CharacterController body; Vector3 start;
    void Start() { body = GetComponent<CharacterController>(); start = transform.position; Cursor.lockState = CursorLockMode.Locked; }
    void Update()
    {
        if (Input.GetKeyDown(KeyCode.Escape)) Cursor.lockState = CursorLockMode.None; if (Input.GetMouseButtonDown(0)) Cursor.lockState = CursorLockMode.Locked;
        if (Cursor.lockState == CursorLockMode.Locked) { transform.Rotate(0, Input.GetAxisRaw("Mouse X") * mouse, 0); pitch = Mathf.Clamp(pitch - Input.GetAxisRaw("Mouse Y") * mouse, -85, 85); }
        var want = transform.TransformDirection(Vector3.ClampMagnitude(new Vector3(Input.GetAxisRaw("Horizontal"), 0, Input.GetAxisRaw("Vertical")), 1)) * (Input.GetKey(KeyCode.LeftShift) ? run : walk);
        pace = Vector3.Lerp(pace, want, 1 - Mathf.Exp(-10 * Time.deltaTime)); fall = body.isGrounded ? -1 : fall - 9.81f * Time.deltaTime; body.Move((pace + Vector3.up * fall) * Time.deltaTime); if (transform.position.y < -20) { body.enabled = false; transform.position = start; body.enabled = true; fall = 0; }
        float before = step; step += pace.magnitude * Time.deltaTime; if (Mathf.Floor(before / .75f) != Mathf.Floor(step / .75f) && body.isGrounded) ShibuyaSound.Step(Mathf.Lerp(.8f, 1.5f, Mathf.InverseLerp(walk, run, pace.magnitude))); float bob = Mathf.Clamp01(pace.magnitude / walk) * .012f; eyes.transform.localPosition = new Vector3(0, 1.62f + Mathf.Sin(step * 8.4f) * bob, 0); eyes.transform.localRotation = Quaternion.Euler(pitch, 0, 0);
        if (city && Input.GetKeyDown(KeyCode.N)) city.Set(!city.night, city.rain); if (city && Input.GetKeyDown(KeyCode.R)) city.Set(city.night, !city.rain);
        if (Input.GetKeyDown(KeyCode.P)) { var dir = Path.Combine(Application.persistentDataPath, "Pictures"); Directory.CreateDirectory(dir); ScreenCapture.CaptureScreenshot(Path.Combine(dir, $"shibuya_{System.DateTime.Now:yyyyMMdd_HHmmss}.png")); }
    }
}
