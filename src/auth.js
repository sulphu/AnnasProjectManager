/* Sign-in page (Supabase back end). */
#login { position: fixed; inset: 0; z-index: 500; display: grid; place-items: center; padding: 16px; background: linear-gradient(180deg, var(--bg2), var(--bg)); }
.lcard { width: min(400px, 100%); padding: 28px; display: grid; gap: 14px; background: var(--glass-solid); }
.lcard h1 { font-size: 24px; }
.lcard p { color: var(--mu); }
.lform { display: grid; gap: 12px; }
.lcard .btn { width: 100%; }
.lnk2 { all: unset; cursor: pointer; font-size: 13px; color: var(--mu); justify-self: start; }
.lnk2:hover { color: var(--ink); }
.lnk2:focus-visible { outline: 2px solid var(--acc); outline-offset: 2px; }
.lmsg { font-size: 13px; color: var(--mu); min-height: 1.2em; }
.lmsg.err { color: var(--bd); }

/* Planner switcher and members (Supabase). */
#appName { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wsbtn { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 4px; max-width: 100%; border-radius: 8px; padding: 2px 6px; margin: -2px -6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wsbtn:hover { background: var(--surface); }
.wsbtn:focus-visible { outline: 2px solid var(--acc); outline-offset: 2px; }
.wsbtn .i { width: 16px; height: 16px; flex: none; opacity: .6; }
.wsmenu { position: fixed; z-index: 400; width: min(300px, calc(100vw - 16px)); padding: 6px; display: grid; gap: 2px; background: var(--glass-solid); box-shadow: 0 12px 40px rgba(0, 0, 0, .14), 0 0 0 .5px var(--line); }
.wsmenu .wsh { font-size: 12px; color: var(--mu); padding: 6px 10px 4px; }
.wsmenu button { all: unset; cursor: pointer; display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 8px; font-size: 14px; }
.wsmenu button:hover, .wsmenu button:focus-visible { background: var(--surface); }
.wsmenu button[aria-checked="true"] { font-weight: 600; }
.wsmenu button[aria-checked="true"]::before { content: '✓'; color: var(--acc); }
.wsmenu button[aria-checked="false"]::before { content: ''; width: .7em; }
.wsmenu .wsn { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wsmenu .wsr { font-size: 12px; color: var(--mu); font-weight: 400; }
.wsmenu hr { border: 0; border-top: .5px solid var(--line); margin: 4px 6px; }
.wsl li { gap: 8px; }
.wsl select { width: auto; }
.wsinv { display: flex; gap: 8px; flex-wrap: wrap; }
.wsinv input { flex: 1 1 200px; }
.wsinv select { width: auto; }
#stName { width: 100%; }
.wsmb { justify-self: start; }
.wslink { all: unset; cursor: pointer; color: var(--acc); text-decoration: underline; text-underline-offset: 2px; }
.wslink:focus-visible { outline: 2px solid var(--acc); outline-offset: 2px; }

/* People and groups (Settings). */
.ppl li { flex-wrap: wrap; }
.ppl .pn { flex: 1 1 120px; min-width: 0; }
.ppl .pmail { flex: 1 1 200px; width: auto; font-size: 13px; }
.grp li { display: grid; gap: 6px; padding: 8px 0; border-bottom: .5px solid var(--line); }
.grp .gh1 { display: flex; align-items: center; gap: 8px; }
.grp select { width: auto; }
#peopleSec { display: grid; gap: 14px; }

/* Notification bell (Supabase). */
.bell { position: relative; }
.nbadge { position: absolute; top: -3px; right: -4px; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 8px; background: var(--bd); color: #fff; font-size: 10.5px; font-weight: 600; line-height: 16px; text-align: center; }
.npanel { position: fixed; z-index: 400; width: min(380px, calc(100vw - 16px)); max-height: min(70vh, 560px); overflow: auto; padding: 8px; background: var(--glass-solid); box-shadow: 0 12px 40px rgba(0, 0, 0, .14), 0 0 0 .5px var(--line); }
.nhead { display: flex; align-items: center; gap: 8px; padding: 4px 6px 8px; }
.nlist { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
.nrow { all: unset; box-sizing: border-box; cursor: pointer; display: flex; gap: 10px; width: 100%; padding: 8px; border-radius: 10px; font-size: 13.5px; line-height: 1.4; }
.nrow:hover, .nrow:focus-visible { background: var(--fill2); }
.nrow:focus-visible { outline: 2px solid var(--acc); outline-offset: -2px; }
.ndot { flex: none; width: 8px; height: 8px; margin-top: 6px; border-radius: 50%; }
.nrow.new .ndot { background: var(--acc); }
.nrow:not(.new) { color: var(--mu); }
.ntext { min-width: 0; overflow-wrap: anywhere; }
.nmeta { display: block; font-size: 12px; color: var(--mu); margin-top: 2px; }
.nempty { padding: 8px 6px 12px; }

/* Overview: collapsible sections and charts. */
.ovsec { margin-bottom: 18px; }
.ovsec > summary { list-style: none; display: flex; align-items: center; gap: 8px; cursor: pointer; padding: 2px 0 10px; user-select: none; -webkit-user-select: none; }
.ovsec > summary::-webkit-details-marker { display: none; }
.ovsec > summary::before { content: ''; flex: none; width: 7px; height: 7px; margin: 0 3px 4px 2px; border-right: 1.5px solid var(--mu); border-bottom: 1.5px solid var(--mu); transform: rotate(45deg); transition: transform .15s; }
.ovsec:not([open]) > summary::before { transform: rotate(-45deg); margin-bottom: 0; }
.ovsec > summary h3 { margin: 0; }
.ovsec > summary:focus-visible { outline: 2px solid var(--acc); outline-offset: 2px; border-radius: 6px; }
.ovsec:not([open]) > summary { padding-bottom: 2px; }
.cols > .ovsec { margin-bottom: 0; }
.ovsec .figs { margin-bottom: 0; }
.charts {
  --k1: light-dark(#257de0, #338ced); --k2: light-dark(#f47230, #e76624); --k3: light-dark(#00b894, #00a888); --k4: light-dark(#f2a600, #d28e05);
  --k5: light-dark(#ee7fac, #e24d8b); --k6: light-dark(#008a17, #0aac23); --k7: light-dark(#6a4ce2, #9887ef); --k8: light-dark(#ec4647, #eb6263);
  --st-todo: light-dark(#b8b8be, #5a5a62); --st-doing: var(--acc); --st-review: var(--wa); --st-done: var(--ok);
}
.chgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 14px; }
.chc { background: var(--surface); border-radius: 14px; padding: 12px 16px 14px; box-shadow: 0 0 0 .5px var(--line); align-self: start; margin: 0; }
.chc.wide { grid-column: span 2; }
@container (max-width: 720px) { .chc.wide { grid-column: auto; } }
.chc > summary { align-items: flex-start; padding-bottom: 10px; }
.chc > summary::before { margin-top: 6px; }
.chc:not([open]) > summary { padding-bottom: 0; }
.chh { flex: 1; min-width: 0; display: grid; }
.chh h3 { margin: 0 0 2px; }
.chbody { display: grid; gap: 10px; }
.chbars { display: grid; gap: 2px; align-content: start; }
.chrow { all: unset; box-sizing: border-box; display: grid; grid-template-columns: minmax(70px, 32%) 1fr 34px; align-items: center; gap: 8px; padding: 4px; border-radius: 6px; cursor: pointer; font-size: 13px; }
.chrow:hover:not(:disabled) { background: var(--fill2); }
.chrow:disabled { cursor: default; }
.chrow:focus-visible, .chcell:focus-visible, .chcol:focus-visible { outline: 2px solid var(--acc); outline-offset: -2px; }
.chl { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cht { position: relative; display: flex; height: 12px; }
.cht > i { display: block; height: 100%; min-width: 2px; background: var(--acc); border-radius: 0 4px 4px 0; }
.cht > i[class^="st-"] { background: var(--c); border-radius: 0; box-shadow: 2px 0 0 var(--opaque); }
.cht > i[class^="st-"]:nth-last-child(1 of i) { border-radius: 0 4px 4px 0; box-shadow: none; }
.chtg { position: absolute; top: -3px; bottom: -3px; border-left: 1.5px dashed var(--ink); opacity: .55; }
.chv { text-align: right; color: var(--mu); font-variant-numeric: tabular-nums; }
.chleg { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 12px; color: var(--mu); }
.chleg i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; background: var(--c, var(--acc)); }
.chleg i.c1 { background: var(--acc); }
.chleg i.c2 { background: var(--ok); }
.chleg i.c3 { background: none; border-top: 2px dashed var(--mu); height: 0; border-radius: 0; vertical-align: 3px; }
.chline { display: grid; gap: 6px; }
.chplot { position: relative; padding-top: 14px; }
.chplot svg { display: block; width: 100%; height: 140px; overflow: visible; }
.chmax { position: absolute; top: 0; left: 0; font-size: 11.5px; color: var(--mu); }
.chln { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.chln.c1 { stroke: var(--acc); }
.chln.c2 { stroke: var(--ok); }
.chln.c3 { stroke: var(--mu); stroke-width: 1.5; stroke-dasharray: 5 5; }
.chbase { stroke: var(--line); stroke-width: 1; }
.chtgl { stroke: var(--ink); stroke-opacity: .5; stroke-dasharray: 4 4; stroke-width: 1.5; }
.chnow { stroke: var(--line); stroke-width: 1; }
.chx { display: flex; justify-content: space-between; font-size: 11.5px; color: var(--mu); }
.chgoal { display: grid; gap: 8px; }
.chbig { font-size: 34px; font-weight: 600; letter-spacing: -.02em; line-height: 1.1; }
.chbig span { font-size: 18px; color: var(--mu); font-weight: 500; }
.chgoal span.pb { width: 100%; height: 8px; border-radius: 4px; }
.chempty { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 14px 16px; border: 1px dashed var(--line); border-radius: 14px; }
/* Donut */
.chdonut { display: grid; grid-template-columns: 132px 1fr; gap: 14px; align-items: center; }
.chdonut svg { width: 132px; height: 132px; display: block; }
.chdonut path { stroke: none; }
.chdonut path.chslice { cursor: pointer; }
.chdonut path.chslice:hover { opacity: .82; }
.chdt { font-size: 20px; font-weight: 600; fill: var(--ink); }
.chds { font-size: 8.5px; fill: var(--mu); }
.chlegrow { grid-template-columns: minmax(0, 1fr) 30px 38px; }
.chsw { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 7px; vertical-align: -1px; }
@container (max-width: 380px) { .chdonut { grid-template-columns: 1fr; justify-items: center; } }
/* Grid */
.chgridt { border-collapse: separate; border-spacing: 3px; font-size: 12.5px; width: 100%; }
.chgridt th { font-weight: 500; color: var(--mu); text-align: center; padding: 2px 4px; white-space: nowrap; }
.chgridt tbody th { text-align: left; color: var(--ink); max-width: 140px; overflow: hidden; text-overflow: ellipsis; }
.chgridt td { padding: 0; text-align: center; }
.chcell { all: unset; box-sizing: border-box; display: block; width: 100%; min-width: 34px; padding: 5px 0; border-radius: 6px; cursor: pointer; font-variant-numeric: tabular-nums; background: color-mix(in srgb, var(--acc) var(--a), transparent); color: var(--ink); }
.chcell.hi { color: #fff; font-weight: 600; }
.chcell:hover { box-shadow: 0 0 0 1.5px var(--ink) inset; }
.chzero { color: var(--line); }
/* Columns: due per week */
.chcols { position: relative; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 6px; height: 170px; }
.chcol { all: unset; box-sizing: border-box; display: grid; grid-template-rows: 16px 1fr auto; gap: 4px; cursor: pointer; border-radius: 6px; text-align: center; min-width: 0; }
.chcol:hover { background: var(--fill2); }
.chcv { font-size: 12px; color: var(--mu); font-variant-numeric: tabular-nums; }
.chcb { position: relative; display: flex; align-items: flex-end; justify-content: center; }
.chcb i { display: block; width: min(70%, 34px); min-height: 2px; background: var(--acc); border-radius: 4px 4px 0 0; }
.chcol.od .chcb i { background: var(--bd); }
.chcl { font-size: 11px; color: var(--mu); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.chcapi { position: absolute; left: -3px; right: -3px; border-top: 1.5px dashed var(--ink); opacity: .5; pointer-events: none; }