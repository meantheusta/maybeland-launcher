/* Логотип MaybeLand: пиксельная «M» на парящем блоке травы.
   Сетка 40×40, заливка прямоугольниками, shapeRendering=crispEdges.
   Свечение и подъём острова — в theme.css, на группе .logo-letter / всём значке. */
export function Mark({ size = 30, className = '' }) {
  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      className={className}
      shapeRendering="crispEdges"
      overflow="visible"
      aria-hidden="true"
      focusable="false"
    >
        <g className="logo-island">
          <rect x="2" y="28" width="1" height="1" fill="#366a29"/>
          <rect x="37" y="28" width="1" height="4" fill="#366a29"/>
          <rect x="1" y="29" width="1" height="3" fill="#366a29"/>
          <rect x="4" y="30" width="1" height="1" fill="#366a29"/>
          <rect x="11" y="30" width="1" height="1" fill="#366a29"/>
          <rect x="23" y="30" width="1" height="2" fill="#366a29"/>
          <rect x="35" y="30" width="1" height="1" fill="#366a29"/>
          <rect x="5" y="31" width="1" height="1" fill="#366a29"/>
          <rect x="12" y="31" width="1" height="1" fill="#366a29"/>
          <rect x="17" y="31" width="1" height="1" fill="#366a29"/>
          <rect x="29" y="31" width="1" height="1" fill="#366a29"/>
          <rect x="34" y="31" width="1" height="1" fill="#366a29"/>
          <rect x="2" y="32" width="2" height="1" fill="#366a29"/>
          <rect x="6" y="32" width="1" height="2" fill="#366a29"/>
          <rect x="10" y="32" width="1" height="2" fill="#366a29"/>
          <rect x="14" y="32" width="1" height="2" fill="#366a29"/>
          <rect x="18" y="32" width="2" height="2" fill="#366a29"/>
          <rect x="22" y="32" width="1" height="2" fill="#366a29"/>
          <rect x="26" y="32" width="1" height="2" fill="#366a29"/>
          <rect x="30" y="32" width="1" height="2" fill="#366a29"/>
          <rect x="33" y="32" width="1" height="2" fill="#366a29"/>
          <rect x="36" y="32" width="1" height="2" fill="#366a29"/>
          <rect x="3" y="33" width="3" height="1" fill="#366a29"/>
          <rect x="7" y="33" width="3" height="1" fill="#366a29"/>
          <rect x="11" y="33" width="3" height="1" fill="#366a29"/>
          <rect x="15" y="33" width="3" height="1" fill="#366a29"/>
          <rect x="20" y="33" width="2" height="1" fill="#366a29"/>
          <rect x="23" y="33" width="3" height="1" fill="#366a29"/>
          <rect x="27" y="33" width="3" height="1" fill="#366a29"/>
          <rect x="31" y="33" width="2" height="1" fill="#366a29"/>
          <rect x="34" y="33" width="2" height="1" fill="#366a29"/>
          <rect x="3" y="28" width="2" height="1" fill="#7fb040"/>
          <rect x="12" y="28" width="16" height="1" fill="#7fb040"/>
          <rect x="35" y="28" width="2" height="1" fill="#7fb040"/>
          <rect x="2" y="29" width="1" height="2" fill="#7fb040"/>
          <rect x="5" y="29" width="2" height="2" fill="#7fb040"/>
          <rect x="8" y="29" width="3" height="1" fill="#7fb040"/>
          <rect x="12" y="29" width="1" height="2" fill="#7fb040"/>
          <rect x="16" y="29" width="2" height="1" fill="#7fb040"/>
          <rect x="19" y="29" width="2" height="1" fill="#7fb040"/>
          <rect x="23" y="29" width="1" height="1" fill="#7fb040"/>
          <rect x="26" y="29" width="2" height="1" fill="#7fb040"/>
          <rect x="30" y="29" width="2" height="1" fill="#7fb040"/>
          <rect x="33" y="29" width="2" height="2" fill="#7fb040"/>
          <rect x="36" y="29" width="1" height="2" fill="#7fb040"/>
          <rect x="3" y="30" width="1" height="2" fill="#7fb040"/>
          <rect x="7" y="30" width="1" height="1" fill="#7fb040"/>
          <rect x="9" y="30" width="2" height="1" fill="#7fb040"/>
          <rect x="13" y="30" width="3" height="1" fill="#7fb040"/>
          <rect x="17" y="30" width="1" height="1" fill="#7fb040"/>
          <rect x="19" y="30" width="1" height="1" fill="#7fb040"/>
          <rect x="21" y="30" width="2" height="2" fill="#7fb040"/>
          <rect x="24" y="30" width="3" height="1" fill="#7fb040"/>
          <rect x="28" y="30" width="2" height="1" fill="#7fb040"/>
          <rect x="31" y="30" width="1" height="1" fill="#7fb040"/>
          <rect x="4" y="31" width="1" height="1" fill="#7fb040"/>
          <rect x="6" y="31" width="1" height="1" fill="#7fb040"/>
          <rect x="9" y="31" width="1" height="1" fill="#7fb040"/>
          <rect x="11" y="31" width="1" height="1" fill="#7fb040"/>
          <rect x="13" y="31" width="1" height="1" fill="#7fb040"/>
          <rect x="15" y="31" width="2" height="1" fill="#7fb040"/>
          <rect x="18" y="31" width="1" height="1" fill="#7fb040"/>
          <rect x="20" y="31" width="1" height="1" fill="#7fb040"/>
          <rect x="24" y="31" width="1" height="1" fill="#7fb040"/>
          <rect x="28" y="31" width="1" height="1" fill="#7fb040"/>
          <rect x="30" y="31" width="1" height="1" fill="#7fb040"/>
          <rect x="32" y="31" width="2" height="1" fill="#7fb040"/>
          <rect x="35" y="31" width="1" height="1" fill="#7fb040"/>
          <rect x="3" y="29" width="1" height="1" fill="#9ad25a"/>
          <rect x="11" y="29" width="1" height="1" fill="#9ad25a"/>
          <rect x="14" y="29" width="1" height="1" fill="#9ad25a"/>
          <rect x="18" y="29" width="1" height="1" fill="#9ad25a"/>
          <rect x="22" y="29" width="1" height="1" fill="#9ad25a"/>
          <rect x="25" y="29" width="1" height="1" fill="#9ad25a"/>
          <rect x="28" y="29" width="1" height="1" fill="#9ad25a"/>
          <rect x="32" y="29" width="1" height="2" fill="#9ad25a"/>
          <rect x="35" y="29" width="1" height="1" fill="#9ad25a"/>
          <rect x="8" y="30" width="1" height="1" fill="#9ad25a"/>
          <rect x="16" y="30" width="1" height="1" fill="#9ad25a"/>
          <rect x="20" y="30" width="1" height="1" fill="#9ad25a"/>
          <rect x="27" y="30" width="1" height="1" fill="#9ad25a"/>
          <rect x="4" y="29" width="1" height="1" fill="#4b8130"/>
          <rect x="15" y="29" width="1" height="1" fill="#4b8130"/>
          <rect x="29" y="29" width="1" height="1" fill="#4b8130"/>
          <rect x="2" y="31" width="1" height="1" fill="#4b8130"/>
          <rect x="7" y="31" width="2" height="2" fill="#4b8130"/>
          <rect x="14" y="31" width="1" height="1" fill="#4b8130"/>
          <rect x="19" y="31" width="1" height="1" fill="#4b8130"/>
          <rect x="25" y="31" width="2" height="1" fill="#4b8130"/>
          <rect x="31" y="31" width="1" height="2" fill="#4b8130"/>
          <rect x="36" y="31" width="1" height="1" fill="#4b8130"/>
          <rect x="4" y="32" width="2" height="1" fill="#4b8130"/>
          <rect x="9" y="32" width="1" height="1" fill="#4b8130"/>
          <rect x="11" y="32" width="3" height="1" fill="#4b8130"/>
          <rect x="15" y="32" width="3" height="1" fill="#4b8130"/>
          <rect x="20" y="32" width="2" height="1" fill="#4b8130"/>
          <rect x="23" y="32" width="3" height="1" fill="#4b8130"/>
          <rect x="27" y="32" width="3" height="1" fill="#4b8130"/>
          <rect x="32" y="32" width="1" height="1" fill="#4b8130"/>
          <rect x="34" y="32" width="2" height="1" fill="#4b8130"/>
          <rect x="3" y="34" width="1" height="1" fill="#2e1a12"/>
          <rect x="35" y="34" width="1" height="2" fill="#2e1a12"/>
          <rect x="4" y="35" width="1" height="1" fill="#2e1a12"/>
          <rect x="5" y="36" width="1" height="1" fill="#2e1a12"/>
          <rect x="34" y="36" width="1" height="1" fill="#2e1a12"/>
          <rect x="6" y="37" width="1" height="2" fill="#2e1a12"/>
          <rect x="33" y="37" width="1" height="1" fill="#2e1a12"/>
          <rect x="7" y="38" width="26" height="1" fill="#2e1a12"/>
          <rect x="4" y="34" width="4" height="1" fill="#673b24"/>
          <rect x="9" y="34" width="3" height="2" fill="#673b24"/>
          <rect x="13" y="34" width="4" height="2" fill="#673b24"/>
          <rect x="18" y="34" width="3" height="4" fill="#673b24"/>
          <rect x="22" y="34" width="4" height="4" fill="#673b24"/>
          <rect x="27" y="34" width="3" height="2" fill="#673b24"/>
          <rect x="31" y="34" width="4" height="2" fill="#673b24"/>
          <rect x="5" y="35" width="4" height="1" fill="#673b24"/>
          <rect x="12" y="35" width="1" height="3" fill="#673b24"/>
          <rect x="17" y="35" width="1" height="3" fill="#673b24"/>
          <rect x="21" y="35" width="1" height="1" fill="#673b24"/>
          <rect x="26" y="35" width="1" height="1" fill="#673b24"/>
          <rect x="30" y="35" width="1" height="3" fill="#673b24"/>
          <rect x="6" y="36" width="1" height="1" fill="#673b24"/>
          <rect x="9" y="36" width="2" height="2" fill="#673b24"/>
          <rect x="13" y="36" width="3" height="2" fill="#673b24"/>
          <rect x="27" y="36" width="2" height="2" fill="#673b24"/>
          <rect x="31" y="36" width="3" height="1" fill="#673b24"/>
          <rect x="7" y="37" width="2" height="1" fill="#673b24"/>
          <rect x="11" y="37" width="1" height="1" fill="#673b24"/>
          <rect x="16" y="37" width="1" height="1" fill="#673b24"/>
          <rect x="21" y="37" width="1" height="1" fill="#673b24"/>
          <rect x="26" y="37" width="1" height="1" fill="#673b24"/>
          <rect x="29" y="37" width="1" height="1" fill="#673b24"/>
          <rect x="31" y="37" width="2" height="1" fill="#673b24"/>
          <rect x="8" y="34" width="1" height="1" fill="#8a5432"/>
          <rect x="17" y="34" width="1" height="1" fill="#8a5432"/>
          <rect x="26" y="34" width="1" height="1" fill="#8a5432"/>
          <rect x="12" y="34" width="1" height="1" fill="#563220"/>
          <rect x="21" y="34" width="1" height="1" fill="#563220"/>
          <rect x="30" y="34" width="1" height="1" fill="#563220"/>
          <rect x="7" y="36" width="2" height="1" fill="#3e2418"/>
          <rect x="11" y="36" width="1" height="1" fill="#3e2418"/>
          <rect x="16" y="36" width="1" height="1" fill="#3e2418"/>
          <rect x="21" y="36" width="1" height="1" fill="#3e2418"/>
          <rect x="26" y="36" width="1" height="1" fill="#3e2418"/>
          <rect x="29" y="36" width="1" height="1" fill="#3e2418"/>
          <rect x="7" y="29" width="1" height="1" fill="#9ad25a" className="logo-spark"/>
          <rect x="13" y="29" width="1" height="1" fill="#9ad25a" className="logo-spark"/>
          <rect x="21" y="29" width="1" height="1" fill="#9ad25a" className="logo-spark"/>
          <rect x="24" y="29" width="1" height="1" fill="#9ad25a" className="logo-spark"/>
          <rect x="18" y="30" width="1" height="1" fill="#9ad25a" className="logo-spark"/>
          <rect x="30" y="30" width="1" height="1" fill="#9ad25a" className="logo-spark"/>
          <rect x="10" y="31" width="1" height="1" fill="#9ad25a" className="logo-spark"/>
          <rect x="27" y="31" width="1" height="1" fill="#9ad25a" className="logo-spark"/>
        </g>
        <g className="logo-letter">
          <rect x="5" y="1" width="7" height="1" fill="#ff9cf5"/>
          <rect x="28" y="1" width="7" height="1" fill="#ff9cf5"/>
          <rect x="4" y="2" width="1" height="4" fill="#ff9cf5"/>
          <rect x="12" y="2" width="1" height="4" fill="#ff9cf5"/>
          <rect x="27" y="2" width="1" height="4" fill="#ff9cf5"/>
          <rect x="35" y="2" width="1" height="4" fill="#ff9cf5"/>
          <rect x="5" y="6" width="2" height="1" fill="#ff9cf5"/>
          <rect x="13" y="6" width="1" height="2" fill="#ff9cf5"/>
          <rect x="26" y="6" width="1" height="2" fill="#ff9cf5"/>
          <rect x="33" y="6" width="2" height="1" fill="#ff9cf5"/>
          <rect x="6" y="7" width="1" height="18" fill="#ff9cf5"/>
          <rect x="33" y="7" width="1" height="18" fill="#ff9cf5"/>
          <rect x="14" y="8" width="1" height="2" fill="#ff9cf5"/>
          <rect x="25" y="8" width="1" height="2" fill="#ff9cf5"/>
          <rect x="15" y="10" width="1" height="2" fill="#ff9cf5"/>
          <rect x="24" y="10" width="1" height="2" fill="#ff9cf5"/>
          <rect x="16" y="12" width="1" height="2" fill="#ff9cf5"/>
          <rect x="23" y="12" width="1" height="2" fill="#ff9cf5"/>
          <rect x="17" y="14" width="1" height="3" fill="#ff9cf5"/>
          <rect x="22" y="14" width="1" height="3" fill="#ff9cf5"/>
          <rect x="13" y="17" width="1" height="10" fill="#ff9cf5"/>
          <rect x="18" y="17" width="1" height="2" fill="#ff9cf5"/>
          <rect x="21" y="17" width="1" height="2" fill="#ff9cf5"/>
          <rect x="26" y="17" width="1" height="10" fill="#ff9cf5"/>
          <rect x="14" y="19" width="1" height="2" fill="#ff9cf5"/>
          <rect x="19" y="19" width="2" height="2" fill="#ff9cf5"/>
          <rect x="25" y="19" width="1" height="2" fill="#ff9cf5"/>
          <rect x="15" y="21" width="2" height="1" fill="#ff9cf5"/>
          <rect x="23" y="21" width="2" height="1" fill="#ff9cf5"/>
          <rect x="16" y="22" width="1" height="1" fill="#ff9cf5"/>
          <rect x="23" y="22" width="1" height="1" fill="#ff9cf5"/>
          <rect x="17" y="23" width="2" height="1" fill="#ff9cf5"/>
          <rect x="21" y="23" width="2" height="1" fill="#ff9cf5"/>
          <rect x="5" y="24" width="1" height="1" fill="#ff9cf5"/>
          <rect x="19" y="24" width="2" height="1" fill="#ff9cf5"/>
          <rect x="34" y="24" width="1" height="1" fill="#ff9cf5"/>
          <rect x="4" y="25" width="1" height="3" fill="#ff9cf5"/>
          <rect x="35" y="25" width="1" height="3" fill="#ff9cf5"/>
          <rect x="12" y="27" width="1" height="1" fill="#ff9cf5"/>
          <rect x="27" y="27" width="1" height="1" fill="#ff9cf5"/>
          <rect x="5" y="28" width="7" height="1" fill="#ff9cf5"/>
          <rect x="28" y="28" width="7" height="1" fill="#ff9cf5"/>
          <rect x="5" y="2" width="4" height="4" fill="#c454ec"/>
          <rect x="28" y="2" width="2" height="13" fill="#c454ec"/>
          <rect x="7" y="6" width="2" height="16" fill="#c454ec"/>
          <rect x="27" y="6" width="1" height="9" fill="#c454ec"/>
          <rect x="9" y="2" width="3" height="26" fill="#9b35e0"/>
          <rect x="30" y="2" width="5" height="4" fill="#9b35e0"/>
          <rect x="12" y="6" width="1" height="21" fill="#9b35e0"/>
          <rect x="30" y="6" width="3" height="14" fill="#9b35e0"/>
          <rect x="13" y="8" width="1" height="9" fill="#9b35e0"/>
          <rect x="26" y="8" width="1" height="9" fill="#9b35e0"/>
          <rect x="14" y="10" width="1" height="9" fill="#9b35e0"/>
          <rect x="25" y="10" width="1" height="9" fill="#9b35e0"/>
          <rect x="15" y="12" width="1" height="9" fill="#9b35e0"/>
          <rect x="24" y="12" width="1" height="9" fill="#9b35e0"/>
          <rect x="16" y="14" width="1" height="3" fill="#9b35e0"/>
          <rect x="23" y="14" width="1" height="3" fill="#9b35e0"/>
          <rect x="27" y="15" width="3" height="12" fill="#9b35e0"/>
          <rect x="30" y="20" width="2" height="8" fill="#9b35e0"/>
          <rect x="7" y="22" width="2" height="6" fill="#9b35e0"/>
          <rect x="5" y="25" width="2" height="3" fill="#9b35e0"/>
          <rect x="28" y="27" width="2" height="1" fill="#9b35e0"/>
          <rect x="16" y="17" width="2" height="4" fill="#8428c4"/>
          <rect x="22" y="17" width="2" height="4" fill="#8428c4"/>
          <rect x="18" y="19" width="1" height="4" fill="#8428c4"/>
          <rect x="21" y="19" width="1" height="4" fill="#8428c4"/>
          <rect x="32" y="20" width="1" height="8" fill="#8428c4"/>
          <rect x="17" y="21" width="1" height="2" fill="#8428c4"/>
          <rect x="19" y="21" width="2" height="3" fill="#8428c4"/>
          <rect x="22" y="21" width="1" height="2" fill="#8428c4"/>
          <rect x="33" y="25" width="2" height="3" fill="#8428c4"/>
        </g>
    </svg>
  )
}

export default Mark
