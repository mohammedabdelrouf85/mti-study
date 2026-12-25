// ER and UML drawings from the study kit
export const DRAW = (() => {
  const svg = (w, h, body, label, min) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}" style="max-width:${Math.round(w * 1.25)}px${min ? `;min-width:${min}px` : ""}">${body}</svg>`;
  // text: _x = solid underline (key), ~x = dashed underline (discriminator), leading spaces indent
  const T = (x, y, s, o = {}) => {
    const u = s.trim()[0] === "_" ? "k" : s.trim()[0] === "~" ? "d" : "";
    const pad = (s.length - s.trimStart().length) * 7, t = u ? s.trim().slice(1) : s.trim();
    return `<text x="${x + pad}" y="${y}" class="${[u, o.c || ""].join(" ").trim()}" text-anchor="${o.a || "middle"}"${o.s ? ` font-size="${o.s}"` : ""}>${t}</text>`;
  };
  const R = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="${c}"/>`;
  // entity with attributes; x = centre, y = top
  const E = (x, y, name, at = [], o = {}) => {
    const w = o.w || 106, l = x - w / 2, h = 26 + (at.length ? at.length * 19 + 8 : 0);
    return (o.weak ? R(l - 4, y - 4, w + 8, h + 8, "box") : "") + R(l, y, w, h, "box") + R(l, y, w, 26, "head") + T(x, y + 18, name) +
      at.map((a, i) => T(l + 10, y + 43 + i * 19, a, { a: "start" })).join("");
  };
  const B = (x, y, name, o = {}) => { // plain box, centred
    const w = o.w || 46, h = o.h || 34;
    return (o.dbl ? R(x - w / 2 - 4, y - h / 2 - 4, w + 8, h + 8, "box") : "") + R(x - w / 2, y - h / 2, w, h, o.plain ? "box" : "head") + T(x, y + 5, name);
  };
  const dia = (x, y, w, h) => `<path class="dia" d="M${x - w} ${y}L${x} ${y - h}L${x + w} ${y}L${x} ${y + h}Z"/>`;
  const D = (x, y, name, o = {}) => { const w = o.w || 58, h = o.h || 34; return (o.dbl ? dia(x, y, w + 8, h + 5) : "") + dia(x, y, w, h) + T(x, y + 5, name); };
  const L = (x1, y1, x2, y2, o = "") => { // o: "2" double, "e" arrow at end, "h" hollow arrow at end, "-" dashed
    const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len, ln = (a, b, c, d) => `<path class="ln${o.includes("-") ? " dash" : ""}" d="M${a} ${b}L${c} ${d}"/>`;
    if (o.includes("2")) return ln(x1 - uy * 2.2, y1 + ux * 2.2, x2 - uy * 2.2, y2 + ux * 2.2) + ln(x1 + uy * 2.2, y1 - ux * 2.2, x2 + uy * 2.2, y2 - ux * 2.2);
    if (o.includes("e")) return ln(x1, y1, x2 - ux * 6, y2 - uy * 6) + `<path class="tip" d="M${x2} ${y2}L${x2 - ux * 11 - uy * 5} ${y2 - uy * 11 + ux * 5}L${x2 - ux * 8} ${y2 - uy * 8}L${x2 - ux * 11 + uy * 5} ${y2 - uy * 11 - ux * 5}Z"/>`;
    if (o.includes("h")) return ln(x1, y1, x2 - ux * 13, y2 - uy * 13) + `<path class="box" d="M${x2} ${y2}L${x2 - ux * 13 - uy * 6} ${y2 - uy * 13 + ux * 6}L${x2 - ux * 13 + uy * 6} ${y2 - uy * 13 - ux * 6}Z"/>`;
    return ln(x1, y1, x2, y2);
  };
  const INS = ["_ID", "name", "salary"], STU = ["_ID", "name", "tot_cred"];
  const adv = (l, r, extra = "", h = 104, top = 6, label = "instructor, advisor, student") => svg(430, h, L(157, top + 45, 111, top + 45, l) + L(273, top + 45, 319, top + 45, r) + E(58, top, "instructor", INS) + E(372, top, "student", STU) + D(215, top + 45, "advisor") + extra, label);
  // instance tables
  const IN = [["76766", "Crick"], ["45565", "Katz"], ["10101", "Srinivasan"], ["98345", "Kim"], ["76543", "Singh"], ["22222", "Einstein"]];
  const ST = [["98988", "Tanaka"], ["12345", "Shankar"], ["00128", "Zhang"], ["76543", "Brown"], ["76653", "Aoi"], ["23121", "Chavez"], ["44553", "Peltier"]];
  const PAIR = [[0, 0, "3 May 2008"], [1, 1, "10 June 2007"], [1, 2, "12 June 2006"], [2, 3, "6 June 2009"], [3, 4, "30 June 2007"], [4, 5, "31 May 2007"], [5, 6, "4 May 2006"]];
  const sets = (mode) => {
    const wide = mode === "date", W = wide ? 500 : 430, rx = W - 142, row = (x, i, [id, n]) => R(x, 8 + i * 28, 136, 23, "head") + `<path class="ln" d="M${x + 50} ${8 + i * 28}v23"/>` + T(x + 25, 24 + i * 28, id, { c: "up", s: 13 }) + T(x + 93, 24 + i * 28, n, { c: "up", s: 14 });
    const y = i => 19.5 + i * 28;
    let b = R(2, 3, 144, 172, "box") + R(rx - 4, 3, 144, 200, "box") + IN.map((r, i) => row(6, i, r)).join("") + ST.map((r, i) => row(rx, i, r)).join("");
    if (mode === "line") b += PAIR.map(([a, c]) => L(142, y(a), rx, y(c))).join("");
    if (wide) b += `<ellipse class="dia" cx="250" cy="103" rx="56" ry="100"/>` + PAIR.map(([a, c, d], i) => L(142, y(a), 206, 34 + i * 23) + L(294, 34 + i * 23, rx, y(c)) + T(250, 38 + i * 23, d, { c: "up", s: 12 })).join("");
    return svg(W, 226, b + T(74, 194, "instructor") + T(rx + 68, 221, "student"), "Entities of instructor and student");
  };
  // set mapping: two ovals
  const map = (na, nb, links, label) => {
    const y = (i, n) => 110 + (i - (n - 1) / 2) * 36, box = (x, i, n, t) => R(x - 15, y(i, n) - 13, 30, 26, "box") + `<text x="${x}" y="${y(i, n) + 5}" text-anchor="middle">${t}<tspan dy="4" font-size="11">${i + 1}</tspan></text>`;
    return svg(300, 216, `<ellipse class="dia" cx="75" cy="112" rx="46" ry="98"/><ellipse class="dia" cx="225" cy="112" rx="46" ry="98"/>` + links.map(([a, b]) => L(90, y(a - 1, na), 210, y(b - 1, nb))).join("") +
      Array.from({ length: na }, (_, i) => box(75, i, na, "a")).join("") + Array.from({ length: nb }, (_, i) => box(225, i, nb, "b")).join("") + T(18, 28, "A", { c: "up" }) + T(282, 28, "B", { c: "up" }), label);
  };
  const ternary = (a) => svg(430, 180, L(215, 53, 215, 85) + L(157, 119, 111, 119, a) + L(273, 119, 319, 119) + E(215, 4, "project", ["…"], { w: 90 }) + E(58, 74, "instructor", INS) + E(372, 74, "student", STU) + D(215, 119, "proj_guide"), "proj_guide between instructor, student and project");
  const COMPLEX = ["_ID", "name", "  first_name", "  middle_initial", "  last_name", "address", "  street", "    street_number", "    street_name", "    apt_number", "  city", "  state", "  zip", "{ phone_number }", "date_of_birth", "age ( )"];
  // small symbols
  const sy = (body, label, w = 200, h = 80) => svg(w, h, body, label);
  const isa = (merged, extra = "") => sy((merged ? L(100, 74, 100, 40, "h") + `<path class="ln" d="M50 92V74H150V92"/>` : L(55, 92, 92, 40, "h") + L(145, 92, 108, 40, "h")) + B(100, 22, "E1") + B(50, 109, "E2") + B(150, 109, "E3") + extra, "Generalization of E1 into E2 and E3", 220, 130);
  const rr = (l, r, extra = "") => sy(L(72, 40, 20, 40, l) + L(128, 40, 180, 40, r) + D(100, 40, "R", { w: 30, h: 30 }) + extra, "Relationship set R");
  const err = (box, bw) => svg(430, 150, L(215, 48, 215, 66, "-") + L(150, 104, 100, 104) + L(280, 104, 330, 104) + box + B(56, 104, "student", { w: 88, h: 38 }) + B(374, 104, "section", { w: 88, h: 38 }) + D(215, 104, "stud_section", { w: 66, h: 38 }), "stud_section between student and section");
  const crow = (x, dir) => `<path class="ln" d="M${x + 14 * dir} 0L${x} -8M${x + 14 * dir} 0L${x} 8"/>`;
  const oval = (x, y, t, c = "") => `<ellipse class="dia ${c}" cx="${x}" cy="${y}" rx="34" ry="19"/>` + T(x, y + 5, t);
  const g = (y, b) => `<g transform="translate(0 ${y})">${b}</g>`;

  return {
    setsPlain: () => sets(""), sets: () => sets("line"), setsDate: () => sets("date"),
    ent2: () => svg(300, 104, E(70, 6, "instructor", INS) + E(230, 6, "student", STU), "Entity sets instructor and student"),
    adv: () => adv("", ""), adv11: () => adv("e", "e"), adv1n: () => adv("e", ""), advn1: () => adv("", "e"), advTotal: () => adv("", "2"),
    advLH: () => adv("", "", T(134, 44, "0..*", { c: "up", s: 14 }) + T(296, 44, "1..1", { c: "up", s: 14 })),
    advDate: () => adv("", "", L(215, 67, 215, 36, "-") + B(215, 20, "date", { w: 62, h: 30, plain: 1 }), 156, 56),
    roles: () => svg(400, 110, L(112, 40, 270, 40) + L(112, 78, 270, 78) + E(58, 8, "course", ["_course_id", "title", "credits"]) + D(310, 59, "prereq", { w: 78, h: 46 }) + T(186, 32, "course_id") + T(186, 98, "prereq_id"), "Relationship prereq with roles course_id and prereq_id"),
    ternary: () => ternary(""), ternaryArrow: () => ternary("e"),
    composite: () => svg(560, 190, [[90, 24, 40, 74], [90, 24, 110, 100], [90, 24, 175, 74], [380, 24, 250, 74], [380, 24, 330, 74], [380, 24, 400, 74], [380, 24, 490, 74], [250, 96, 130, 154], [250, 96, 262, 154], [250, 96, 420, 154]].map(p => L(...p)).join("") +
      [[90, 18, "name"], [380, 18, "address"], [40, 90, "first_name"], [110, 116, "middle_initial"], [180, 90, "last_name"], [250, 90, "street"], [330, 90, "city"], [400, 90, "state"], [500, 90, "postal_code"], [120, 172, "street_number"], [262, 172, "street_name"], [430, 172, "apartment_number"]].map(p => T(...p)).join(""), "Composite attributes name and address", 460),
    complex: () => svg(220, 350, E(110, 6, "instructor", COMPLEX, { w: 190 }), "Entity set instructor with complex attributes"),
    map11: () => map(4, 3, [[1, 1], [2, 2], [3, 3]], "Mapping from A to B"), map1n: () => map(3, 5, [[1, 1], [1, 2], [2, 3], [2, 4], [3, 5]], "Mapping from A to B"),
    mapn1: () => map(5, 3, [[1, 1], [2, 1], [3, 2], [4, 3], [5, 3]], "Mapping from A to B"), mapnn: () => map(4, 4, [[1, 1], [1, 2], [2, 1], [3, 3], [4, 3]], "Mapping between A and B"),
    weak: () => svg(450, 116, L(150, 53, 111, 53, "e") + L(290, 53, 334, 53, "2") + E(58, 8, "course", ["_course_id", "title", "credits"]) + E(390, 8, "section", ["~sec_id", "~semester", "~year"], { weak: 1 }) + D(220, 53, "sec_course", { w: 62, h: 38, dbl: 1 }), "Weak entity set section identified by course"),
    uni: () => svg(880, 720, L(132, 60, 375, 60, "e") + L(70, 100, 70, 480, "2") + L(275, 128, 375, 82, "e") + L(230, 179, 212, 220, "2") + L(585, 128, 485, 82, "e") + L(630, 179, 652, 220, "2") +
      L(360, 265, 268, 265, "e") + L(480, 265, 602, 265) + L(230, 309, 262, 356) + L(309, 399, 376, 466, "2") + L(640, 309, 606, 356) + L(551, 399, 484, 466) + L(638, 380, 700, 380, "-") +
      L(203, 525, 123, 525, "e") + L(338, 525, 374, 525, "2") + L(487, 525, 540, 525, "2") + L(677, 525, 735, 525, "e") + L(430, 565, 430, 590, "2") + L(430, 650, 430, 668, "e") +
      `<path class="ln" d="M17 540H6V632H24M123 540H142V632H124"/>` + T(34, 676, "course_id", { s: 14 }) + T(140, 676, "prereq_id", { s: 14 }) +
      E(430, 38, "department", ["_dept_name", "building", "budget"], { w: 110 }) + E(210, 220, "instructor", INS, { w: 114 }) + E(660, 220, "student", STU, { w: 114 }) + E(70, 480, "course", ["_course_id", "title", "credits"], { w: 106 }) + E(430, 470, "section", ["~sec_id", "~semester", "~year"], { w: 104, weak: 1 }) +
      E(800, 470, "time_slot", ["_time_slot_id", "{ day", "   start_time", "   end_time }"], { w: 130 }) + E(430, 668, "classroom", [], { w: 330 }).replace("classroom", "classroom (<tspan class='k'>building</tspan>, <tspan class='k'>room_number</tspan>, capacity)") +
      B(745, 380, "grade", { w: 90, h: 32, plain: 1 }) + D(70, 60, "course_dept", { w: 64, h: 40 }) + D(240, 148, "inst_dept", { w: 60, h: 38 }) + D(620, 148, "stud_dept", { w: 60, h: 38 }) + D(420, 265, "advisor", { w: 60, h: 38 }) + D(280, 380, "teaches", { w: 58, h: 38 }) + D(580, 380, "takes", { w: 58, h: 38 }) +
      D(271, 525, "sec_course", { w: 60, h: 36, dbl: 1 }) + D(607, 525, "sec_time_slot", { w: 70, h: 40 }) + D(430, 620, "sec_class", { w: 60, h: 30 }) + D(74, 632, "prereq", { w: 50, h: 28 }), "ER diagram for a university", 760),
    instDept: () => svg(450, 260, L(148, 92, 170, 70, "e") + L(105, 140, 84, 164, "2") + L(302, 92, 280, 70, "e") + L(345, 140, 366, 164, "2") + L(167, 209, 115, 209, "e") + L(283, 209, 335, 209) +
      E(225, 6, "department", ["_dept_name", "building", "budget"], { w: 108 }) + E(60, 164, "instructor", INS) + E(390, 164, "student", STU) + D(118, 114, "inst_dept", { w: 56, h: 32 }) + D(332, 114, "stud_dept", { w: 56, h: 32 }) + D(225, 209, "advisor"), "inst_dept and stud_dept lead to department"),
    spec: () => svg(400, 310, L(130, 144, 178, 112, "h") + L(300, 144, 236, 112, "h") + L(118, 232, 118, 200, "h") + `<path class="ln" d="M62 250V232H200V250"/>` +
      E(207, 4, "person", ["_ID", "name", "street", "city"], { w: 96 }) + E(118, 144, "employee", ["salary"], { w: 100 }) + E(310, 144, "student", ["tot_credits"], { w: 104 }) + E(62, 250, "instructor", ["rank"], { w: 100 }) + E(204, 250, "secretary", ["hours_per_week"], { w: 134 }), "person specialised into employee and student"),
    agg1: () => svg(430, 300, L(215, 38, 215, 66) + L(157, 100, 111, 100) + L(273, 100, 319, 100) + L(74, 119, 180, 192) + L(356, 119, 250, 192) + `<path class="ln" d="M266 21H424V206H273"/>` + L(215, 240, 215, 262) +
      B(215, 21, "project", { w: 100 }) + B(60, 100, "instructor", { w: 102, h: 38 }) + B(370, 100, "student", { w: 102, h: 38 }) + D(215, 100, "proj_guide") + D(215, 206, "eval_for") + B(215, 280, "evaluation", { w: 104 }), "eval_for repeats what proj_guide says"),
    agg2: () => svg(430, 290, R(2, 2, 426, 142, "frame") + L(215, 44, 215, 62) + L(157, 96, 111, 96) + L(273, 96, 319, 96) + L(215, 144, 215, 166) + L(215, 234, 215, 254) +
      B(215, 27, "project", { w: 100 }) + B(62, 96, "instructor", { w: 100, h: 38 }) + B(368, 96, "student", { w: 100, h: 38 }) + D(215, 96, "proj_guide") + D(215, 200, "eval_for") + B(215, 271, "evaluation", { w: 104 }), "proj_guide aggregated and linked to evaluation"),
    errA: () => svg(430, 120, L(157, 52, 111, 52) + L(273, 52, 319, 52, "e") + E(58, 4, "student", ["ID", "name", "tot_cred", "dept_name"]) + E(372, 4, "department", ["dept_name", "building", "budget"]) + D(215, 52, "stud_dept"), "stud_dept with dept_name repeated in student"),
    errB: () => err(R(165, 2, 100, 46, "box") + T(175, 20, "assignment", { a: "start" }) + T(175, 40, "marks", { a: "start" })),
    fixC: () => svg(560, 140, L(140, 48, 140, 66, "-") + L(92, 100, 78, 100) + L(190, 100, 212, 100) + L(318, 100, 345, 100, "2") + L(457, 100, 478, 100, "e") + B(140, 30, "marks", { w: 70, h: 34, plain: 1 }) + B(40, 100, "student", { w: 76 }) + D(140, 100, "marks_in", { w: 50 }) + B(265, 100, "assignment", { w: 98, dbl: 1 }) + D(400, 100, "sec_assign", { w: 50, dbl: 1 }) + B(517, 100, "section", { w: 78 }), "assignment as a weak entity set", 470),
    fixD: () => svg(430, 200, `<g transform="translate(0 50)">` + L(215, 48, 215, 66, "-") + L(150, 104, 100, 104) + L(280, 104, 330, 104) + B(56, 104, "student", { w: 88, h: 38 }) + B(374, 104, "section", { w: 88, h: 38 }) + D(215, 104, "stud_section", { w: 66, h: 38 }) + `</g>` + R(130, 2, 170, 96, "box") + ["{assignment_marks", "   assignment", "   marks", "}"].map((s, i) => T(140, 22 + i * 22, s, { a: "start" })).join(""), "Multivalued composite attribute on stud_section"),
    phone: () => svg(560, 118, L(290, 56, 306, 56) + L(418, 56, 434, 56) + E(60, 4, "instructor", ["_ID", "name", "salary", "phone_number"], { w: 114 }) + T(150, 60, "or", { c: "up" }) + E(238, 11, "instructor", INS, { w: 104 }) + D(362, 56, "inst_phone", { w: 56 }) + E(494, 11, "phone", ["_phone_number", "location"], { w: 120 }), "phone as an attribute or as an entity", 470),
    reg: () => svg(430, 208, L(146, 45, 164, 45, "2") + L(284, 45, 266, 45, "2") + L(74, 76, 62, 110, "e") + L(356, 76, 368, 110, "e") + E(215, 10, "registration", ["…"], { w: 102 }) + D(82, 45, "section_reg", { w: 64, h: 36 }) + D(348, 45, "student_reg", { w: 64, h: 36 }) + E(60, 110, "section", ["~sec_id", "~semester", "~year"], { w: 100 }) + E(370, 110, "student", STU, { w: 100 }), "registration between section and student"),
    conv: () => svg(500, 200, L(90, 88, 90, 62) + L(62, 116, 42, 116) + L(118, 116, 138, 116) + B(90, 46, "A", { w: 34 }) + B(24, 116, "B", { w: 34 }) + B(156, 116, "C", { w: 34 }) + D(90, 116, "R", { w: 28, h: 28 }) +
      L(350, 132, 350, 116, "2") + L(350, 64, 350, 40, "e") + L(332, 150, 314, 150, "2") + L(262, 150, 236, 150, "e") + L(368, 150, 386, 150, "2") + L(438, 150, 464, 150, "e") + B(350, 23, "A", { w: 34 }) + B(219, 150, "B", { w: 34 }) + B(481, 150, "C", { w: 34 }) + B(350, 150, "E", { w: 36, h: 36 }) +
      D(350, 90, "R<tspan dy='4' font-size='10'>A</tspan>", { w: 27, h: 27 }) + D(288, 150, "R<tspan dy='4' font-size='10'>B</tspan>", { w: 27, h: 27 }) + D(412, 150, "R<tspan dy='4' font-size='10'>C</tspan>", { w: 27, h: 27 }), "R replaced by the entity set E and three binary relationships"),
    symEntity: () => sy(B(100, 40, "E", { w: 90, h: 50 }), "Rectangle"), symRel: () => sy(D(100, 40, "R", { w: 34 }), "Diamond"), symIdent: () => sy(D(100, 42, "R", { w: 34, dbl: 1 }), "Double diamond", 200, 84),
    symTotal: () => sy(L(84, 40, 130, 40, "2") + D(54, 40, "R", { w: 30, h: 30 }) + B(153, 40, "E"), "R joined to E by a double line"),
    symAttrs: () => svg(150, 160, E(75, 6, "E", ["A1", "A2", "  A2.1", "  A2.2", "{A3}", "A4( )"], { w: 110 }), "Entity set E with six attribute lines"),
    symPK: () => svg(150, 66, E(75, 6, "E", ["_A1"], { w: 100 }), "A1 with a solid underline"), symDisc: () => svg(150, 66, E(75, 6, "E", ["~A1"], { w: 100 }), "A1 with a dashed underline"),
    symMM: () => rr("", ""), sym11: () => rr("e", "e"), symM1: () => rr("", "e"),
    symLH: () => sy(L(80, 44, 140, 44) + D(50, 44, "R", { w: 30, h: 30 }) + B(163, 44, "E") + T(110, 36, "l..h", { c: "up", s: 14 }), "l..h on the line between R and E"),
    symRole: () => sy(L(80, 44, 150, 44) + D(50, 44, "R", { w: 30, h: 30 }) + B(173, 44, "E") + T(115, 34, "role-name", { c: "up", s: 13 }), "role-name on the line between R and E", 210),
    symISA: () => isa(false), symDisjoint: () => isa(true), symTotalGen: () => isa(true, L(108, 50, 146, 50, "-") + T(168, 55, "total", { c: "up", s: 14 })),
    chenAttrs: () => svg(340, 190, L(76, 82, 146, 140) + L(170, 88, 170, 140) + L(130, 34, 160, 62) + L(214, 34, 182, 62) + L(262, 82, 194, 140) + L(262, 152, 194, 152) + oval(48, 72, "_A1") + oval(170, 72, "A2") + oval(122, 22, "A2.1") + oval(222, 22, "A2.2") + `<ellipse class="dia" cx="292" cy="72" rx="39" ry="24"/>` + oval(292, 72, "A3") + oval(296, 152, "A4", "dash") + B(170, 156, "E", { w: 48 }), "Chen notation for attributes"),
    chenThree: () => { const tri = x => `<path class="dia" d="M${x - 38} 32H${x + 38}L${x} 78Z"/>` + T(x, 50, "ISA"); return svg(380, 106, B(60, 54, "", { w: 66, h: 44, dbl: 1 }) + L(190, 10, 190, 32) + L(190, 78, 190, 98) + tri(190) + L(320, 10, 320, 32, "2") + L(320, 78, 320, 98) + tri(320), "Double rectangle, ISA triangle, ISA triangle with a double line"); },
    chenCard: () => svg(300, 230, [["*", "*"], ["1", "1"], ["*", "1"]].map(([a, b], i) => g(i * 76, L(57, 40, 120, 40) + L(180, 40, 243, 40) + B(34, 40, "E1") + B(266, 40, "E2") + D(150, 40, "R", { w: 30, h: 30 }) + T(88, 34, a, { c: "up" }) + T(212, 34, b, { c: "up" }))).join(""), "Chen: star and star, 1 and 1, star and 1"),
    crow: () => svg(400, 190, [["many-to-many", 1, 1], ["one-to-one", 0, 0], ["many-to-one", 1, 0]].map(([t, a, b], i) => g(34 + i * 60, L(177, 0, 353, 0) + (a ? crow(177, 1) : "") + (b ? crow(353, -1) : "") + B(154, 0, "E1") + B(376, 0, "E2") + T(265, -7, "R", { c: "up" }) + T(4, 5, t, { c: "up", a: "start", s: 15 }))).join(""), "Crow's feet: many-to-many, one-to-one, many-to-one"),
    partBoth: () => svg(300, 150, L(57, 40, 120, 40, "2") + L(180, 40, 243, 40) + B(34, 40, "E1") + B(266, 40, "E2") + D(150, 40, "R", { w: 30, h: 30 }) + g(118, L(57, 0, 243, 0) + crow(57, 1) + crow(243, -1) + `<circle class="box" cx="76" cy="0" r="5"/><path class="ln" d="M223 -9V9"/>` + B(34, 0, "E1") + B(266, 0, "E2") + T(150, -7, "R", { c: "up" })), "Total and partial participation in Chen and crow's feet"),
    umlClass: () => svg(380, 124, T(90, 16, "ER", { c: "up" }) + T(290, 16, "UML", { c: "up" }) + E(90, 28, "E", ["A1", "M1( )"], { w: 100 }) + E(290, 28, "E", ["–A1", "+M1( )"], { w: 100 }) + `<path class="ln" d="M240 78H340"/>`, "Entity in ER and class in UML"),
    umlBin: () => svg(320, 70, L(57, 40, 263, 40) + B(34, 40, "E1") + B(286, 40, "E2") + T(86, 32, "role1", { c: "up", s: 14 }) + T(160, 32, "R") + T(234, 32, "role2", { c: "up", s: 14 }), "UML binary relationship"),
    umlAttr: () => svg(320, 140, L(57, 112, 263, 112) + L(160, 64, 160, 112, "-") + E(160, 6, "R", ["A1"], { w: 70 }) + B(34, 112, "E1") + B(286, 112, "E2") + T(90, 104, "role1", { c: "up", s: 14 }) + T(230, 104, "role2", { c: "up", s: 14 }), "UML relationship with attributes"),
    umlCard: () => svg(370, 150, T(24, 45, "ER", { c: "up" }) + T(24, 119, "UML", { c: "up" }) + `<g transform="translate(60 0)">` + L(57, 40, 120, 40) + L(180, 40, 243, 40) + B(34, 40, "E1") + B(266, 40, "E2") + D(150, 40, "R", { w: 30, h: 30 }) + T(88, 32, "0..*", { c: "up", s: 14 }) + T(212, 32, "0..1", { c: "up", s: 14 }) + g(114, L(57, 0, 243, 0) + B(34, 0, "E1") + B(266, 0, "E2") + T(82, -8, "0..1", { c: "up", s: 14 }) + T(150, -8, "R") + T(218, -8, "0..*", { c: "up", s: 14 })) + `</g>`, "Cardinality positions in ER and UML"),
    umlNary: () => svg(260, 110, L(57, 55, 100, 55) + L(150, 45, 213, 26) + L(150, 65, 213, 84) + D(130, 55, "R", { w: 30, h: 30 }) + B(34, 55, "E1") + B(236, 24, "E2") + B(236, 86, "E3"), "n-ary relationship"),
    umlGen: () => svg(440, 134, `<path class="ln dash" d="M48 66H152"/>` + L(55, 92, 92, 40, "h") + L(145, 92, 108, 40, "h") + B(100, 22, "E1") + B(50, 109, "E2") + B(150, 109, "E3") + T(164, 60, "overlapping", { c: "up", s: 14, a: "start" }) + `<g transform="translate(230 0)">` + L(100, 74, 100, 40, "h") + `<path class="ln" d="M50 92V74H150V92"/>` + B(100, 22, "E1") + B(50, 109, "E2") + B(150, 109, "E3") + T(116, 60, "disjoint", { c: "up", s: 14, a: "start" }) + `</g>`, "UML overlapping and disjoint generalization"),
    // exam drawings
    xUni: () => svg(400, 434, L(89, 90, 147, 60, "e") + L(313, 90, 253, 60, "e") + L(62, 132, 62, 160, "2") + L(338, 132, 338, 160, "2") + L(154, 205, 117, 205, "e") + L(246, 205, 285, 205, "2") + L(338, 251, 338, 272) + L(338, 328, 338, 354) + L(243, 300, 292, 300, "-") +
      E(200, 6, "department", ["_dept_name", "building"]) + E(62, 160, "instructor", ["_ins_id", "name", "salary"], { w: 110 }) + E(338, 160, "course", ["_course_id", "title", "credits"]) + E(338, 354, "student", ["_stu_id", "name"]) + D(62, 104, "works_in", { w: 54, h: 28 }) + D(338, 104, "offers", { w: 50, h: 28 }) + D(200, 205, "teaches", { w: 46, h: 28 }) + D(338, 300, "takes", { w: 46, h: 28 }) + B(205, 300, "grade", { w: 76, h: 30, plain: 1 }), "Model ER diagram: department, instructor, course, student", 280),
    xClinic: () => svg(420, 274, L(64, 92, 64, 78, "e") + L(64, 148, 64, 176, "2") + L(166, 221, 121, 221) + L(254, 221, 299, 221) + L(210, 164, 210, 193, "-") +
      E(64, 6, "department", ["_dept_no", "dept_name"], { w: 114 }) + E(64, 176, "doctor", ["_doc_id", "name", "specialty"], { w: 114 }) + E(356, 176, "patient", ["_pat_id", "name", "{ phone }"], { w: 114 }) + D(64, 120, "works_in", { w: 54, h: 28 }) + D(210, 221, "treats", { w: 44, h: 28 }) + B(210, 148, "start_date", { w: 96, h: 32, plain: 1 }), "ER diagram: department, doctor, patient", 280),
    xHotel: () => svg(400, 312, L(148, 55, 115, 55, "e") + L(244, 55, 277, 55, "2") + L(334, 105, 334, 132) + L(334, 188, 334, 214) + L(251, 160, 288, 160, "-") +
      E(62, 10, "hotel", ["_hotel_id", "name", "city"]) + E(334, 10, "room", ["~room_no", "type", "price"], { weak: 1 }) + E(334, 214, "guest", ["_guest_id", "name", "{ phone }"]) + D(196, 55, "has", { w: 40, h: 28, dbl: 1 }) + D(334, 160, "books", { w: 46, h: 28 }) + B(205, 160, "check_in", { w: 92, h: 32, plain: 1 }), "Model ER diagram: hotel, weak entity set room, guest", 280),
    xVehicle: () => svg(380, 236, L(185, 150, 185, 97, "h") + `<path class="ln" d="M85 176V150H285V176"/>` + T(196, 128, "total, disjoint", { c: "up", s: 14, a: "start" }) + E(185, 6, "vehicle", ["_plate", "model", "price"]) + E(85, 176, "car", ["doors"]) + E(285, 176, "truck", ["max_load"]), "vehicle specialised into car and truck"),
    xBook: () => svg(412, 288, L(115, 44, 158, 44) + L(242, 44, 287, 44, "2") + L(340, 99, 340, 120, "2") + L(340, 180, 340, 208, "e") +
      E(62, 8, "author", ["_author_id", "name"]) + D(200, 44, "writes", { w: 42, h: 28 }) + E(340, 8, "book", ["_isbn", "title", "price"]) + D(340, 150, "published_by", { w: 64, h: 30 }) + E(340, 208, "publisher", ["_pub_id", "name"]), "ER diagram: author, book, publisher", 280),
    xSupply: () => svg(410, 212, L(205, 59, 205, 86) + L(157, 115, 115, 115) + L(253, 115, 295, 115) + L(205, 144, 205, 172, "-") +
      E(205, 6, "part", ["_part_id"]) + E(62, 88, "supplier", ["_s_id"]) + E(348, 88, "project", ["_proj_id"]) + D(205, 115, "supply", { w: 48, h: 29 }) + B(205, 188, "quantity", { w: 92, h: 32, plain: 1 }), "Ternary relationship supply", 280),
    umlWeak: () => svg(300, 60, L(57, 30, 243, 30) + `<path class="tip" d="M57 30L73 21L89 30L73 39Z"/>` + B(34, 30, "E1") + B(266, 30, "E2"), "UML composition with a filled diamond at E1"),
  };
})();
