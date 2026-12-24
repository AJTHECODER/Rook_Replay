// Friendly drawings of the three legends (/legends). They are cartoons made for CheckBlitz, not copies of a photo.
// Every drawing fills a 200 x 200 box and stands on its bottom edge.
const INK = '#2b1a10';
const eyes = (y, look, brown = '#4a2d18') => [76, 124].map(x => `<ellipse cx="${x}" cy="${y}" rx="11" ry="12" fill="#fff" stroke-width="3.500"/><circle cx="${x + look}" cy="${y + 1}" r="6.500" fill="${brown}" stroke="none"/><circle cx="${x + look + 2}" cy="${y - 2}" r="2.200" fill="#fff" stroke="none"/>`).join('');
const ears = (y, skin) => `<ellipse cx="46" cy="${y}" rx="9" ry="13" fill="${skin}"/><ellipse cx="154" cy="${y}" rx="9" ry="13" fill="${skin}"/>`;
const face = (skin, shade) => `<path d="M48 84C46 42 154 42 152 84 154 122 136 154 100 156 64 154 46 122 48 84z" fill="${skin}"/><path d="M152 84C154 122 136 154 100 156 128 140 138 116 136 62 148 68 152 76 152 84z" fill="${shade}" stroke="none"/>`;

const DRAW = {
  // Wild dark hair, big staring eyes, dark suit and thin tie.
  tal: () => `<path d="M22 202C22 170 48 158 78 152H122C152 158 178 170 178 202z" fill="#33415e"/><path d="M78 152 100 200 122 152 112 144H88z" fill="#fff"/><path d="M94 160H106L110 200H90z" fill="#d8331f"/><path d="M78 152 62 168 88 202H98zM122 152 138 168 112 202H102z" fill="#26314a"/>
    <path d="M42 92C28 60 40 30 66 28 72 12 108 6 120 20 150 16 172 50 158 94z" fill="#2c211d"/>${ears(96, '#f0c09a')}${face('#f7cfac', '#e8b48c')}
    <path d="M46 84C44 50 62 40 80 38 74 50 86 54 104 46 122 54 138 48 154 84 146 72 140 66 132 64 112 70 84 68 66 60 56 66 50 74 46 84z" fill="#2c211d"/><path d="M60 40C56 30 60 22 66 18M118 28C126 18 138 18 146 24" fill="none"/>
    ${eyes(94, 0)}<path d="M60 76C68 68 80 70 88 78M140 76C132 68 120 70 112 78" fill="none" stroke-width="7"/><path d="M99 94C96 108 88 116 94 120 99 123 105 122 108 119" fill="none" stroke-width="4"/><path d="M78 133C92 142 110 142 124 129" fill="none"/><path d="M122 125 128 131" stroke-width="4"/>`,
  // Neatly combed black hair, calm smile, cream suit and bow tie.
  capablanca: () => `<path d="M22 202C22 170 48 158 78 152H122C152 158 178 170 178 202z" fill="#f2e3bd"/><path d="M78 152 100 200 122 152 112 144H88z" fill="#fff"/><path d="M78 152 58 166 86 202H98zM122 152 142 166 114 202H102z" fill="#dcc590"/>
    <path d="M98 164 76 154V178zM102 164 124 154V178z" fill="#0e6f82"/><circle cx="100" cy="166" r="6" fill="#0e6f82"/>
    <path d="M44 90C36 40 62 22 100 22S164 40 156 90z" fill="#1d1a22"/>${ears(96, '#dfa878')}${face('#ecb98a', '#d79f6e')}
    <path d="M46 88C46 56 56 46 72 40 100 34 146 40 154 88 150 72 142 62 128 60 104 60 82 58 68 50 60 60 50 70 46 88z" fill="#1d1a22"/><path d="M72 40C96 30 126 32 144 50M86 46C104 40 122 42 136 52" fill="none" stroke="#5d5a70" stroke-width="3"/>
    ${eyes(95, 1)}<path d="M64 80C70 75 80 75 87 79M136 80C130 75 120 75 113 79" fill="none" stroke-width="5.500"/><path d="M100 96C98 108 93 114 98 118 101 120 105 119 107 117" fill="none" stroke-width="4"/><path d="M76 129C88 145 112 145 124 129 108 133 92 133 76 129z" fill="#fff" stroke-width="4"/>`,
  // Young, wavy brown hair with a side parting, high collar, bow and a purple coat of the 1850s.
  morphy: () => `<path d="M22 202C22 170 48 158 78 152H122C152 158 178 170 178 202z" fill="#6d4aa8"/><path d="M80 146 100 202 120 146z" fill="#ffc93c"/><path d="M78 144 64 160 88 176 100 158 112 176 136 160 122 144z" fill="#fff"/><path d="M64 160 46 168 80 202H98L88 176zM136 160 154 168 120 202H102L112 176z" fill="#51348a"/>
    <path d="M100 166C84 152 72 158 74 168S88 178 100 170C112 178 124 178 126 168S116 152 100 166z" fill="#2b2335"/><circle cx="96" cy="190" r="3" fill="${INK}" stroke="none"/>
    <path d="M40 104C26 84 32 66 42 60 40 36 66 22 84 28 104 14 138 20 146 38 166 46 172 70 162 86 168 96 164 104 160 108z" fill="#6b3f22"/>${ears(98, '#f4c9a8')}${face('#fbdcc0', '#efc3a0')}
    <path d="M44 98C38 78 46 58 66 48 60 60 66 66 76 62 96 58 118 46 128 40 146 50 160 74 156 98 152 86 146 74 134 68 126 74 116 74 110 68 96 76 78 78 64 72 54 78 48 86 44 98z" fill="#6b3f22"/><path d="M66 48C74 38 88 34 100 36M128 40C138 40 146 46 150 54" fill="none" stroke="#a36a3c" stroke-width="4"/>
    ${eyes(100, -1, '#3b5a78')}<path d="M65 85C71 80 80 80 86 84M135 85C129 80 120 80 114 84" fill="none" stroke-width="5"/><path d="M100 102C98 110 95 114 99 117 102 118 105 118 106 116" fill="none" stroke-width="4"/><path d="M84 133C94 141 108 141 118 131" fill="none"/><g fill="#f5a58c" stroke="none" opacity=".6"><circle cx="66" cy="120" r="8"/><circle cx="134" cy="120" r="8"/></g>`,
};
export const legendPicture = (id, px) => `<svg class="lg-pic" viewBox="8 2 184 198"${px ? ` width="${px}" height="${px}"` : ''} aria-hidden="true"><g stroke="${INK}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">${DRAW[id]()}</g></svg>`;
