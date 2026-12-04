import { ImageResponse } from 'next/og';

export const alt = 'OnePeek: send secrets that disappear';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  const grid = 'rgba(32,52,70,0.08)';
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#FFFFFF',
          backgroundImage: `radial-gradient(circle at 50% 22%, rgba(245,138,198,0.14), rgba(255,255,255,0) 55%), linear-gradient(180deg, ${grid} 1px, transparent 1px), linear-gradient(90deg, ${grid} 1px, transparent 1px)`,
          backgroundSize: '100% 100%, 48px 48px, 48px 48px',
          color: '#15120F',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 22, height: 92 }}>
          <div style={{ position: 'relative', display: 'flex', width: 190, height: 82 }}>
            <div style={{ position: 'absolute', left: 0, top: 24, width: 58, height: 58, borderRadius: 29, background: '#FFAB00' }} />
            <div style={{ position: 'absolute', left: 30, top: 16, width: 58, height: 58, borderRadius: 29, background: '#FF710D' }} />
            <div style={{ position: 'absolute', left: 60, top: 8, width: 66, height: 66, borderRadius: 33, background: '#F71961' }} />
            <div style={{ position: 'absolute', left: 98, top: 16, width: 58, height: 58, borderRadius: 29, background: '#9C008E' }} />
            <div style={{ position: 'absolute', left: 132, top: 24, width: 58, height: 58, borderRadius: 29, background: '#4F08BE' }} />
          </div>
          <div style={{ fontSize: 64, fontWeight: 700, letterSpacing: -3, color: '#15120F' }}>OnePeek</div>
        </div>
        <div style={{ marginTop: 34, fontSize: 50, letterSpacing: -1 }}>Send secrets that disappear.</div>
        <div style={{ marginTop: 20, fontSize: 20, letterSpacing: 3, textTransform: 'uppercase', color: '#526574' }}>
          Encrypted in your browser · read once · gone
        </div>
      </div>
    ),
    size,
  );
}
