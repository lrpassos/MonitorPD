export function Logo({ big = false }: { big?: boolean }) {
  return (
    <div className={`flex items-center ${big ? 'gap-4' : 'gap-3'}`}>
      <span className="logo-glow">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" className={`${big ? 'size-16' : 'size-11'} rounded-xl shadow-[0_0_24px_rgb(27_163_248/0.4)]`} />
      </span>
      <div className="leading-tight">
        <div className={`logo-name ${big ? 'text-3xl' : 'text-xl'} font-extrabold tracking-tight`}>Monitor<span className="text-sky">PD</span></div>
        <div className="text-xs font-semibold text-mute">PRODED Tecnologia</div>
      </div>
    </div>
  );
}
