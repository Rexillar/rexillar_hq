'use client';

import Image from 'next/image';

export default function Logo({ size = 'md', showText = true, subtitle = 'Organization workspace', className = '' }) {
  const dimensions = { sm: { mark: 24, logo: 102, subSize: 10 }, md: { mark: 32, logo: 148, subSize: 11 }, lg: { mark: 44, logo: 188, subSize: 12 }, xl: { mark: 56, logo: 236, subSize: 13 } };
  const config = dimensions[size] || dimensions.md;
  const image = showText ? '/rexillar-wordmark.png' : '/Rexillar-R-Monogram.png';
  const width = showText ? config.logo : config.mark;
  const height = showText ? Math.round(config.logo * 0.28) : config.mark;
  return <div className={`ops-logo-container ${className}`} style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start', userSelect: 'none' }}>
    <Image key={image} unoptimized={!showText} src={image} alt={showText ? 'REXILLAR' : ''} width={width} height={height} style={{ display: 'block', height: 'auto', objectFit: 'contain' }} priority />
    {showText && subtitle && <span style={{ fontSize: config.subSize, fontWeight: 600, color: 'var(--text-secondary)', letterSpacing: '0.3px', marginTop: 4 }}>{subtitle}</span>}
  </div>;
}
