export default function Identity({ name }) {
  const parts = (name || 'Rexillar').trim().split(/\s+/);
  const hue = [...name || 'R'].reduce((sum, letter) => sum * 17 % 360 + letter.charCodeAt(0), 0) % 360;
  return <span aria-hidden="true" className="rx-avatar" style={{ background: 'hsl(' + hue + ' 24% 20%)', color: 'hsl(' + hue + ' 63% 83%)' }}>
    {parts.slice(0, 2).map(part => part[0]).join('').toUpperCase()}
  </span>;
}
