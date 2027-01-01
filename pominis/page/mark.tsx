/** The Pominis sign where OpenFilm draws its own. It stands in the place of their file while the page is built, so it takes nothing from beside it: the outlines are those of home/brand.json. */
const TOP =
  'M65.140 44.250C65.140 28.640 73.360 14.190 86.770 6.220C100.180 -1.760 116.800 -2.080 130.520 5.370L493.370 202.570C504.040 208.370 509.420 220.670 506.420 232.440C503.430 244.210 492.830 252.450 480.690 252.450H71.040C67.780 252.450 65.140 249.810 65.140 246.550V44.250Z';
const FOOT =
  'M0 283.130C0 279.870 2.650 277.230 5.900 277.230H415.550C427.700 277.230 438.300 285.470 441.290 297.240C444.280 309.010 438.910 321.310 428.230 327.110L65.380 524.310C51.670 531.760 35.050 531.440 21.640 523.460C8.220 515.490 0 501.040 0 485.430V283.130Z';
export function BrandLogo({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 507 530"
      className={`block shrink-0 ${className ?? ''}`.trim()}
      role="img"
      aria-label="Pominis Studio"
    >
      <path d={TOP} fill="#ff2d55" />
      <path d={FOOT} fill="currentColor" />
    </svg>
  );
}
