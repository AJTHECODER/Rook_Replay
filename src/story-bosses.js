// The six bosses of story mode (/story), each a chess piece turned pirate. All of it is drawn here, no picture files.
// Every drawing stands on the bottom of a 200 x 220 box.
const INK = '#2b1a10';
const eye = (x, y, r, px = 0, py = 0) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke-width="4"/><circle cx="${x + px}" cy="${y + py}" r="${r * .45}" fill="${INK}" stroke="none"/>`;
const foot = (fill, shade) => `<path d="M44 207v-7c0-11 7-18 18-19h76c11 1 18 8 18 19v7c0 4-3 7-7 7H51c-4 0-7-3-7-7z" fill="${fill}"/><path d="M47 201h106v6c0 3-2 5-5 5H52c-3 0-5-2-5-5z" fill="${shade}" stroke="none"/>`;
const flame = (x, y, k, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})"><path d="M0 0C-17-2-20-18-11-29-10-22-6-21-5-25-6-37 1-44 6-48 5-38 19-30 17-14 16-4 9 0 0 0z" fill="#ff8a2b"/><path d="M0-3C-8-5-8-13-3-18-1-13 2-15 3-21 9-14 9-5 0-3z" fill="#ffe27a" stroke="none"/></g>`;

const DRAW = {
  pawn: () => `<path d="M76 150C44 164 26 150 27 128" fill="none" stroke-width="17"/><path d="M76 150C44 164 26 150 27 128" fill="none" stroke="#d1774b" stroke-width="8"/>
    <path d="M22 126 6 60c-2-9 9-12 13-4l14 66z" fill="#e9c48c"/><path d="M10 124 40 116" stroke-width="9"/><path d="M11 124 39 116.500" stroke="#ffc93c" stroke-width="3"/>
    <path d="M80 116C80 146 58 158 55 184H145C142 158 120 146 120 116z" fill="#d1774b"/><path d="M112 116H120C120 146 142 158 145 184H124C124 160 110 150 112 116z" fill="#9c3d29" stroke="none"/>
    <path d="M67 148C90 158 112 158 134 148L139 161C114 172 86 172 61 161z" fill="#fff6e2"/><path d="M67 155C90 165 112 165 134 155" fill="none" stroke="#2f6fb0" stroke-width="4"/>
    ${foot('#d1774b', '#9c3d29')}<ellipse cx="100" cy="116" rx="36" ry="10" fill="#bb5938"/>
    <circle cx="100" cy="72" r="43" fill="#e08a5b"/><path d="M118 34a43 43 0 0 1-6 79 60 60 0 0 0 6-79z" fill="#bb5938" stroke="none"/>
    <path d="M139 52C158 44 166 50 172 42 173 56 160 62 142 60 156 68 160 76 158 86 146 82 140 70 136 60z" fill="#d8331f"/>
    <path d="M57 64C54 14 146 14 143 64 118 48 82 48 57 64z" fill="#f04a34"/><path d="M61 55C84 41 116 41 139 55" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="1 9"/>
    <path d="M60 60 118 78" stroke-width="4"/><path d="M66 68 92 72C92 88 84 92 78 91 69 90 64 80 66 68z" fill="${INK}"/>${eye(116, 78, 11, -3, 1)}<path d="M104 63 128 66" stroke-width="5"/>
    <path d="M78 98C92 108 110 106 120 95" fill="none"/><path d="M97 104v8h8v-9z" fill="#fff" stroke-width="3"/>`,

  knight: () => `<path d="M40 214C34 178 52 146 82 138L142 134C172 146 184 182 184 214z" fill="#b8322a"/><path d="M150 138C172 150 184 182 184 214H150C156 180 156 156 140 136z" fill="#7d1c1c" stroke="none"/>
    <path d="M84 138 112 214 144 134z" fill="#fff6e2"/><path d="M78 140 108 214H84C74 190 68 166 70 144zM144 134 116 214H136C148 188 152 160 150 138z" fill="#8f2320"/>
    <g fill="#ffc93c" stroke-width="3"><circle cx="66" cy="176" r="5"/><circle cx="71" cy="196" r="5"/><circle cx="162" cy="176" r="5"/><circle cx="158" cy="196" r="5"/></g>
    <g transform="translate(8 4) scale(4)" stroke-width="1.25"><path d="M22 10C32.500 11 36.500 20 35 37H18C16 30 25 32.500 23 18z" fill="#6b4a38"/><path d="M24 18C24.400 20.900 18.500 25.400 16 27 13 29 13.200 31.300 11 31 10 30 12.400 28 11 28 10 28 11.200 29.200 10 30 9 30 6 31 6 26 6 24 12 14 12 14S13.900 12.100 14 10.500C13.300 9.500 13.500 8.500 13.500 7.500 14.500 6.500 16.500 10 16.500 10H18.500S19.300 8 21 7C22 7 22 10 22 10z" fill="#8a6249"/><path d="M22.600 10.500C33 12 38 21 35.500 36 33 34 34 31 32 30 33 27 30.500 26 31 23 28.500 22 29.500 19 27 17.500 27 14.500 24 14 22.600 10.500z" fill="#241a22"/><path d="M7 25.500C10 24 13 25 14.500 27.500 12.500 29.300 13 31.200 11 31 10 30 12.400 28 11 28 10 28 11.200 29.200 10 30 9 30 6 31 7 25.500z" fill="#e6c9a6" stroke-width=".8"/><circle cx="9" cy="26.500" r=".7" fill="${INK}" stroke="none"/><circle cx="16.200" cy="16.800" r="2" fill="#fff" stroke-width=".9"/><circle cx="15.700" cy="17.200" r=".9" fill="${INK}" stroke="none"/><path d="M13 14.600 18.800 14.800" stroke-width="1.300"/><path d="M8.500 23.200C11 22 13 22.200 15 23.300" fill="none" stroke-width=".9"/></g>
    <g transform="translate(-2 -9)"><path d="M116 24C134-4 168 2 184 26 166 18 150 22 136 38z" fill="#fff6e2"/><path d="M178 21C160 12 142 16 128 32" fill="none" stroke-width="3"/>
    <path d="M24 44C40 48 48 38 54 20 72 6 104 8 116 24 126 40 146 40 158 32 158 60 132 72 92 66 56 66 30 62 24 44z" fill="#2c3f78"/><path d="M29 50C52 62 126 72 154 42" fill="none" stroke="#ffc93c" stroke-width="4"/>
    <g fill="#fff" stroke="none"><circle cx="83" cy="34" r="9"/><path d="M78 40h10v7h-10z"/></g><g fill="#2c3f78" stroke="none"><circle cx="79.500" cy="34" r="2.500"/><circle cx="86.500" cy="34" r="2.500"/></g></g>`,

  bishop: () => `<path d="M184 212V44C184 22 160 24 162 42" fill="none" stroke-width="13"/><path d="M184 210V44C184 24 162 26 162 42" fill="none" stroke="#a9713f" stroke-width="5"/>
    <g transform="translate(18 2)"><circle cx="144" cy="66" r="26" fill="#c9ff8a" opacity=".35" stroke="none"/><path d="M144 44v8" /><path d="M134 54h20l5 24h-30z" fill="#d9ff7a"/><path d="M130 54h28M127 79h34" stroke-width="7"/><path d="M144 58v18" stroke-width="3"/></g>
    <path d="M100 104C58 108 38 156 32 214H168C162 156 142 108 100 104z" fill="#5b3f94"/><path d="M118 107C146 118 162 164 168 214H132C140 172 134 134 118 107z" fill="#3b2769" stroke="none"/><path d="M100 128V214M74 146C68 168 64 190 63 214" fill="none" stroke="#3b2769" stroke-width="4"/>
    <path d="M136 142C156 142 170 144 182 138" fill="none" stroke-width="26"/><path d="M134 142C154 142 168 144 178 139" fill="none" stroke="#5b3f94" stroke-width="17"/><circle cx="184" cy="137" r="9" fill="#d9c7e8"/>
    <path d="M100 20C68 46 50 74 56 104 62 130 138 130 144 104 150 74 132 46 100 20z" fill="#7452b5"/><path d="M112 32C140 56 152 80 144 104 140 118 122 122 108 123 130 100 134 66 112 32z" fill="#54378f" stroke="none"/>
    <circle cx="100" cy="17" r="9" fill="#ffc93c"/><path d="M128 48 106 66" stroke-width="7"/><path d="M68 88C70 66 130 66 132 88 134 116 112 122 100 122S66 116 68 88z" fill="#170f2b"/>
    <g stroke="none"><path d="M76 86 95 95C93 104 78 102 76 86zM124 86 105 95C107 104 122 102 124 86z" fill="#d9ff7a"/><circle cx="87" cy="95" r="2.600" fill="#170f2b"/><circle cx="113" cy="95" r="2.600" fill="#170f2b"/></g>
    <path d="M88 111C96 116 104 116 112 111" stroke="#d9ff7a" stroke-width="3" fill="none"/>
    <g fill="#eef4fb" stroke="none"><path d="M10 216C4 200 24 192 34 202 42 188 66 190 70 204 84 196 98 206 92 216z" opacity=".95"/><path d="M104 216C104 204 122 198 132 206 142 194 164 196 168 206 184 202 194 208 190 216z" opacity=".85"/></g>`,

  rook: () => `<path d="M46 118C20 118 14 140 18 158" fill="none" stroke-width="34"/><path d="M46 118C20 118 14 140 18 158" fill="none" stroke="#8fa0a8" stroke-width="24"/><path d="M154 118C180 118 186 140 182 158" fill="none" stroke-width="34"/><path d="M154 118C180 118 186 140 182 158" fill="none" stroke="#6b7c86" stroke-width="24"/>
    <path d="M46 76H154L160 184H40z" fill="#a5b4ba"/><path d="M126 76H154L160 184H130z" fill="#74868f" stroke="none"/>
    ${foot('#a5b4ba', '#74868f')}<path d="M34 22H62V38H84V22H116V38H138V22H166V60L154 80H46L34 60z" fill="#b9c6ca"/><path d="M140 24H164V60L153 78H130z" fill="#82949c" stroke="none"/><path d="M36 58H164" stroke-width="4"/>
    <g fill="none" stroke="#6b7c86" stroke-width="4"><path d="M54 172H72M64 162V172M134 166H152M142 156V166M48 48h12M100 46h14"/></g>
    <g fill="#6fbf5a" stroke-width="3"><path d="M34 60C36 74 46 78 48 90 54 88 54 80 60 80H46z"/><path d="M34 22H62V28C54 34 50 26 46 32 42 38 36 32 34 28z"/><path d="M60 181C66 172 74 178 80 174 86 172 92 176 96 181z"/></g>
    <path d="M52 90 96 104V114H56zM148 90 104 104V114H144z" fill="#5a6a73"/><path d="M60 108H94V114C92 126 64 126 60 114zM106 108H140V114C136 126 108 126 106 114z" fill="#ffe27a"/><g fill="${INK}" stroke="none"><circle cx="82" cy="114" r="5"/><circle cx="118" cy="114" r="5"/></g>
    <path d="M68 164V150C68 130 132 130 132 150V164z" fill="#26313a"/><g fill="#fff6e2" stroke-width="3"><path d="M74 163V152H85V163zM89.500 163V152H100.500V163zM105 163V152H116V163z"/><path d="M80 138.500 90 136V145H80zM112 136 122 139V145H112z"/></g>
    <g stroke-width="5"><rect x="2" y="148" width="36" height="32" rx="9" fill="#a5b4ba"/><rect x="162" y="148" width="36" height="32" rx="9" fill="#82949c"/></g><path d="M12 158v10M21 158v10M30 158v10M172 158v10M181 158v10M190 158v10" stroke-width="3"/>`,

  queen: () => `${flame(66, 84, 1.25, -38)}${flame(134, 84, 1.25, 38)}${flame(58, 108, 1.15, -62)}${flame(142, 108, 1.15, 62)}
    <path d="M80 150C44 166 24 146 26 122" fill="none" stroke-width="17"/><path d="M80 150C44 166 24 146 26 122" fill="none" stroke="#ffd9b8" stroke-width="8"/>${flame(26, 116, .95)}
    <path d="M84 116C82 140 78 146 70 156 52 170 40 190 38 214H162C160 190 148 170 130 156 122 146 118 140 116 116z" fill="#d8331f"/><path d="M108 116H116C118 140 122 146 130 156 148 170 160 190 162 214H130C132 178 108 158 108 116z" fill="#8f1a1a" stroke="none"/>
    <path d="M38 214C40 204 42 197 45 191 56 204 68 182 80 198 92 182 108 182 120 198 132 182 144 204 155 191 158 197 160 204 162 214z" fill="#ff8a2b"/><path d="M72 153C90 162 110 162 128 153" fill="none" stroke="#ffc93c" stroke-width="6"/>
    <path d="M76 118C88 128 112 128 124 118L132 132C112 146 88 146 68 132z" fill="#ffc93c"/><path d="M100 130l7 8-7 9-7-9z" fill="#4fd0e0" stroke-width="3"/>
    <circle cx="100" cy="82" r="38" fill="#ffd9b8"/><path d="M116 48a38 38 0 0 1-8 71 54 54 0 0 0 8-71z" fill="#f0b48b" stroke="none"/>
    <path d="M62 78C62 50 80 50 100 60 120 50 138 50 138 78 126 72 112 70 100 62 88 70 74 72 62 78z" fill="#ff8a2b"/>
    <path d="M62 56 48 18 74 36 82 6 100 32 118 6 126 36 152 18 138 56C114 48 86 48 62 56z" fill="#ffc93c"/><g fill="#f04a34" stroke-width="4"><circle cx="48" cy="16" r="6"/><circle cx="82" cy="8" r="6"/><circle cx="118" cy="8" r="6"/><circle cx="152" cy="16" r="6"/></g>
    <path d="M74 84C80 76 90 78 94 88 86 92 78 92 74 84zM126 84C120 76 110 78 106 88 114 92 122 92 126 84z" fill="#fff" stroke-width="4"/><circle cx="86" cy="85" r="3.600" fill="${INK}" stroke="none"/><circle cx="114" cy="85" r="3.600" fill="${INK}" stroke="none"/><path d="M72 76 92 80M128 76 108 80" stroke-width="5"/>
    <path d="M86 102C94 110 108 110 116 99" fill="none" stroke="#a3131a" stroke-width="6"/>`,

  king: () => `<path d="M154 150C176 146 182 130 178 112" fill="none" stroke-width="27"/><path d="M154 150C176 146 182 130 178 112" fill="none" stroke="#2f5d9c" stroke-width="17"/>
    <path d="M62 112C34 128 26 174 24 214H176C174 174 166 128 138 112z" fill="#2f5d9c"/><path d="M138 112C166 128 174 174 176 214H138C146 180 146 142 126 112z" fill="#183866" stroke="none"/>
    <path d="M24 214C25 205 25 198 27 190 38 184 46 194 56 188 68 182 76 192 88 188 102 184 112 194 124 188 136 182 146 194 158 188 164 186 170 187 173 190 175 198 175 205 176 214z" fill="#eef4fb"/>
    <path d="M92 4H108V16H121V31H108V46H92V31H79V16H92z" fill="#ffc93c"/><path d="M52 78 40 36 66 52 82 36 100 50 118 36 134 52 160 36 148 78z" fill="#ffc93c"/><path d="M128 48 134 52 160 36 148 78H128z" fill="#d6951a" stroke="none"/><g fill="#4fd0e0" stroke-width="3"><circle cx="76" cy="64" r="5"/><circle cx="100" cy="64" r="6"/><circle cx="124" cy="64" r="5"/></g>
    <path d="M56 78H144V112C144 134 56 134 56 112z" fill="#c9d9ee"/>
    <path d="M70 90 94 98C92 108 74 106 70 90zM130 90 106 98C108 108 126 106 130 90z" fill="#fff36b" stroke-width="4"/>
    <path d="M58 108C40 108 38 128 50 134 42 150 60 162 72 156 78 176 104 184 114 170 130 174 142 162 138 150 156 148 160 128 146 122 150 108 136 104 128 110 118 104 108 106 100 112 90 104 70 102 58 108z" fill="#fff"/><path d="M146 122C160 128 156 148 138 150 142 162 130 174 114 170 124 156 132 146 134 126 138 118 142 118 146 122z" fill="#c4d3e6" stroke="none"/><path d="M84 128C94 120 106 120 116 128 106 126 94 126 84 128z" fill="${INK}" stroke-width="3"/><path d="M70 136C72 144 80 146 86 142M104 152C110 156 120 152 122 144" fill="none" stroke="#9fb3cd" stroke-width="4"/>
    <path d="M62 82 94 92M138 82 106 92" stroke="#fff" stroke-width="13"/><path d="M62 82 94 92M138 82 106 92" stroke="#fff" stroke-width="8"/>
    <path d="M186 30 158 86H174L160 134 198 72H180L196 30z" fill="#ffe23d"/><circle cx="177" cy="106" r="12" fill="#c9d9ee"/>`,
};
export const boss = piece => `<g stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">${DRAW[piece]()}</g>`;
export const PIECES = Object.keys(DRAW);
