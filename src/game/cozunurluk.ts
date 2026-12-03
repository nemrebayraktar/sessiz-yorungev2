// Otomatik çözünürlük (saf fonksiyon; birim testli). Kalabalık sahnede kare süresi uzarsa çözünürlük kademeli düşer,
// hiçbir zaman tabanın ~%60'ının ve 0,8'in altına inmez; kare hızı ~6 sn boyunca rahatlayınca (≥50 fps) geri çıkar.
// Eskiden geri çıkmak için 69+ fps gerekiyordu: 60 Hz ekranda hiç geri çıkmıyor, görüntü pikselleşip öyle kalıyordu.
export type ResState = { pr: number; prMax: number; slow: number; fastRun: number }

export function adaptResolution(st: ResState, dt: number): boolean {
  if (dt > 0.022) st.slow++
  else st.slow = Math.max(0, st.slow - 1)
  const prMin = Math.max(0.8, st.prMax * 0.6)
  if (st.slow > 45 && st.pr > prMin + 0.01) {
    st.pr = Math.max(prMin, st.pr - 0.15)
    st.slow = -240
    st.fastRun = 0
    return true
  }
  if (dt < 0.02) st.fastRun++
  else st.fastRun = Math.max(0, st.fastRun - 3)
  if (st.fastRun > 360 && st.pr < st.prMax - 0.01) {
    st.pr = Math.min(st.prMax, st.pr + 0.15)
    st.fastRun = 0
    return true
  }
  return false
}
