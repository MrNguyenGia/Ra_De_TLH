/* examTemplate.js – Giao diện đề thi LaTeX đẹp, 5 bảng màu, 3 chế độ xuất.
   Dùng: const T=require('./examTemplate'); const tex=T.buildDocument(exam,{theme:'xanh',mode:'exam'});
   Chạy trong trình duyệt: window.ExamTemplate. Biên dịch bằng XeLaTeX (Overleaf: Menu > Compiler > XeLaTeX). */
(function (root) {
  'use strict';

  // ================= 1. BẢNG MÀU (HTML hex, không có #) =================
  var THEMES = {
    xanh: { name: 'Xanh học đường', accent: '1F5FA8', dark: '123C6B', light: 'EAF1FA', ok: '2E8B57', bad: 'C0392B' },
    tim:  { name: 'Tím đề thi',     accent: '6A2C91', dark: '3F1A58', light: 'F3EBF8', ok: '2E8B57', bad: 'C0392B' },
    luc:  { name: 'Lục bảo',        accent: '1B7F6B', dark: '0E4C40', light: 'E6F5F1', ok: '2E8B57', bad: 'C0392B' },
    cam:  { name: 'Cam ấm',         accent: 'C75B12', dark: '7A3508', light: 'FCEFE3', ok: '2E8B57', bad: 'B03A2E' },
    muc:  { name: 'Mực in (đen trắng)', accent: '2B2B2B', dark: '000000', light: 'EFEFEF', ok: '2B2B2B', bad: '2B2B2B' }
  };

  // ================= 2. TIỆN ÍCH =================
  function esc(s) { // thoát ký tự đặc biệt cho chuỗi cấu hình (KHÔNG dùng cho nội dung câu hỏi vì đã là LaTeX)
    return String(s == null ? '' : s).replace(/\\/g, '\\textbackslash{}').replace(/([&%#_{}$])/g, '\\$1').replace(/~/g, '\\textasciitilde{}').replace(/\^/g, '\\textasciicircum{}');
  }
  function fmtNum(x) { return String(Math.round(x * 100) / 100).replace('.', '{,}'); }
  function plainLen(s) { // độ dài "nhìn thấy" của một phương án (bỏ lệnh LaTeX) để tự chọn số cột
    return String(s || '').replace(/\\(mathrm|text|textbf|left|right|,|;|!|quad)\b/g, '').replace(/\\[a-zA-Z]+/g, 'x').replace(/[{}$^_]/g, '').length;
  }
  function autoCols(opts) {
    var m = Math.max.apply(null, opts.map(plainLen));
    return m <= 13 ? 4 : m <= 34 ? 2 : 1;
  }
  var LET = ['A', 'B', 'C', 'D', 'E', 'F'];

  // ================= 3. PHẦN MỞ ĐẦU (preamble) =================
  function buildPreamble(o) {
    var th = THEMES[o.theme] || THEMES.xanh, m = o.meta || {};
    var cfg = [
      '% ===================== CẤU HÌNH (có thể sửa trực tiếp trên Overleaf) =====================',
      '\\def\\ExportMode{' + (o.mode || 'exam') + '}   % exam = đề thi | solution = có lời giải | practice = luyện tập',
      '\\newcommand{\\QBase}{' + (o.qBase || '0.42cm') + '}   % khoảng cách nền giữa các câu',
      '\\newcommand{\\QGap}{' + (o.qGap || '0cm') + '}    % chỉnh thêm (được phép âm)',
      '\\newcommand{\\TextRatio}{' + (o.textRatio || '0.56') + '}   % tỉ lệ cột chữ khi có hình bên cạnh',
      '\\newcommand{\\FigScale}{' + (o.figScale || '0.85') + '}   % co giãn hình 0.7 … 1.5',
      '\\newcommand{\\FigMaxWr}{0.42}   % chế độ Tự động: hình rộng tối đa 42% bề ngang trang',
      '\\newcommand{\\FigMaxH}{' + (o.figMaxH || '4.3cm') + '}   % chế độ Tự động: hình cao tối đa',
      '\\newcommand{\\LineGap}{' + (o.lineGap || '0.75cm') + '}   % khoảng cách dòng kẻ (luyện tập)',
      '\\newcommand{\\SoGD}{' + esc(m.soGD || '') + '}',
      '\\newcommand{\\Truong}{' + esc(m.truong || '') + '}',
      '\\newcommand{\\TenDe}{' + esc(m.tenDe || 'ĐỀ KIỂM TRA') + '}',
      '\\newcommand{\\NamHoc}{' + esc(m.namHoc || '') + '}',
      '\\newcommand{\\MonLop}{' + esc(m.monLop || '') + '}',
      '\\newcommand{\\ThoiGian}{' + esc(m.thoiGian || '') + '}',
      '\\newcommand{\\LoaiDe}{' + esc(m.loaiDe || '') + '}',
      '\\newcommand{\\MaDe}{' + esc(m.maDe || '') + '}',
      '\\definecolor{accent}{HTML}{' + th.accent + '}',
      '\\definecolor{accentdark}{HTML}{' + th.dark + '}',
      '\\definecolor{accentlight}{HTML}{' + th.light + '}',
      '\\definecolor{okcol}{HTML}{' + th.ok + '}',
      '\\definecolor{badcol}{HTML}{' + th.bad + '}'
    ].join('\n');
    return '% !TEX program = xelatex\n' + [
      '\\documentclass[12pt,a4paper]{article}',
      '\\usepackage{fontspec}',
      '\\setmainfont{Latin Modern Roman}',
      '\\setsansfont{texgyreheros}[Extension=.otf,UprightFont=*-regular,BoldFont=*-bold,ItalicFont=*-italic,BoldItalicFont=*-bolditalic]',
      '\\usepackage{amsmath,amssymb}',
      '\\usepackage[top=2.2cm,bottom=1.9cm,left=1.8cm,right=1.8cm,headheight=15pt,footskip=0.95cm]{geometry}',
      '\\usepackage[table]{xcolor}',
      '\\usepackage{graphicx,array,tabularx,enumitem,tasks,fancyhdr,lastpage,needspace}',
      '\\usepackage{tikz}',
      '\\usetikzlibrary{arrows.meta,calc,patterns,decorations.pathmorphing,decorations.markings}',
      '\\usepackage[most]{tcolorbox}',
      '\\setlength{\\parindent}{0pt}\\setlength{\\parskip}{3pt}\\linespread{1.08}',
      '\\setlist{nosep}',
      cfg,
      o.figurePrelude ? '% ---- kiểu vẽ hình của kho mẫu ----\n' + o.figurePrelude : '',
      BODY_MACROS
    ].join('\n');
  }

  var BODY_MACROS = String.raw`
% ===================== CHẾ ĐỘ =====================
\newif\ifsol \newif\ifprac
\def\tmpmode{solution}\ifx\ExportMode\tmpmode\soltrue\fi
\def\tmpmode{practice}\ifx\ExportMode\tmpmode\practrue\fi

% ===================== TRANG: đầu trang / chân trang =====================
\newcommand{\PagePill}{\tikz[baseline=(p.base)]\node[draw=accent,fill=accentlight,rounded corners=6pt,inner xsep=7pt,inner ysep=2pt,font=\sffamily\scriptsize\bfseries,text=accentdark](p){Trang \thepage/\pageref{LastPage}};}
\pagestyle{fancy}\fancyhf{}
\fancyhead[L]{\sffamily\scriptsize\color{accentdark}\MonLop\ifx\TenDe\empty\else\ \raisebox{0.1ex}{\textbullet}\ \TenDe\fi}
\fancyhead[R]{\ifx\MaDe\empty\else{\sffamily\scriptsize\bfseries\color{accentdark}Mã đề \MaDe}\fi}
\fancyfoot[C]{\PagePill}
\fancyfoot[L]{\sffamily\tiny\color{gray}\Truong}
\fancyfoot[R]{\sffamily\tiny\color{gray}\ifsol Có lời giải\else\ifprac Luyện tập\fi\fi}
\renewcommand{\headrulewidth}{0.6pt}\renewcommand{\headrule}{\hbox to\headwidth{\color{accent}\leaders\hrule height \headrulewidth\hfill}}
\renewcommand{\footrulewidth}{0pt}
\fancypagestyle{first}{\fancyhf{}\fancyfoot[C]{\PagePill}\fancyfoot[L]{\sffamily\tiny\color{gray}\Truong}\renewcommand{\headrulewidth}{0pt}}

% ===================== TIÊU ĐỀ ĐỀ THI =====================
\newcommand{\fillin}[1]{\makebox[#1]{\dotfill}}
\newcommand{\SBDboxes}{{\setlength{\fboxsep}{0pt}\setlength{\fboxrule}{0.7pt}\color{accent}%
  \fbox{\rule{0pt}{15pt}\rule{11pt}{0pt}}\hspace{2pt}\fbox{\rule{0pt}{15pt}\rule{11pt}{0pt}}\hspace{2pt}\fbox{\rule{0pt}{15pt}\rule{11pt}{0pt}}\hspace{2pt}%
  \fbox{\rule{0pt}{15pt}\rule{11pt}{0pt}}\hspace{2pt}\fbox{\rule{0pt}{15pt}\rule{11pt}{0pt}}\hspace{2pt}\fbox{\rule{0pt}{15pt}\rule{11pt}{0pt}}}}
\newcommand{\MaDeBox}{\ifx\MaDe\empty\else\begin{tikzpicture}
  \node[draw=accent,fill=accentlight,rounded corners=5pt,line width=1pt,inner xsep=6pt,inner ysep=4pt](m){\parbox{1.9cm}{\centering{\sffamily\tiny\bfseries\color{accentdark}MÃ ĐỀ}\par\vspace{2pt}{\sffamily\bfseries\LARGE\color{accent}\MaDe}}};
  \end{tikzpicture}\fi}
\newcommand{\MakeTitle}{%
\thispagestyle{first}
\begin{tcolorbox}[enhanced,colback=white,colframe=accent,coltitle=white,colbacktitle=accent,boxrule=0.9pt,arc=5pt,
  fonttitle=\sffamily\bfseries\large,center title,
  title={\MakeUppercase{\TenDe}\ifx\NamHoc\empty\else\ \ \raisebox{0.15ex}{\textbullet}\ \ \NamHoc\fi},
  left=9pt,right=9pt,top=8pt,bottom=8pt,toptitle=3pt,bottomtitle=3pt,
  drop fuzzy shadow=accent!25]
 \begin{tabularx}{\linewidth}{@{}>{\centering\arraybackslash}p{6.6cm}>{\centering\arraybackslash}X>{\centering\arraybackslash}p{2.5cm}@{}}
  {\sffamily\small\SoGD}\par\smallskip{\sffamily\bfseries\small\Truong}\par\smallskip{\sffamily\scriptsize\bfseries\color{accent}\LoaiDe}
  &
  {\sffamily\bfseries\Large\MonLop}\par\medskip{\itshape\small\ThoiGian}\par\smallskip{\small\itshape(Đề thi có \pageref*{LastPage} trang)}
  &
  \MaDeBox \\
 \end{tabularx}
 \par\vspace{6pt}{\color{accent!35}\hrule height .6pt}\vspace{8pt}
 \noindent{\sffamily\bfseries Họ và tên:}\,\fillin{4.6cm}\ \ {\sffamily\bfseries Lớp:}\,\fillin{1.4cm}\hfill{\sffamily\bfseries Số báo danh:}\,\SBDboxes
\end{tcolorbox}
\vspace{4pt}}

% ===================== BANNER PHẦN =====================
% Banner được cất vào hộp và chỉ in ra cùng câu đầu tiên của phần (không bao giờ bị bỏ lẻ cuối trang).
\newsavebox{\bxPart}\newif\ifpartpend
\newcommand{\PartBanner}[4]{\noindent
\begin{tcolorbox}[enhanced,colback=accentlight,colframe=accentlight,boxrule=0pt,arc=3.5pt,left=0pt,right=7pt,top=3.4pt,bottom=3.4pt,
  overlay={\fill[accent,rounded corners=3.5pt]([xshift=0pt]frame.south west) rectangle ([xshift=2.15cm]frame.north west);}]
 \begin{tabular}{@{}>{\centering\arraybackslash}m{2.15cm}@{\hskip7pt}>{\raggedright\arraybackslash}m{\dimexpr\linewidth-2.15cm-7pt-7pt-1.9cm-14pt\relax}@{\hskip7pt}>{\raggedleft\arraybackslash}m{1.9cm}@{}}
  {\sffamily\bfseries\color{white}PHẦN #1} & {\small\sffamily\bfseries\color{accentdark}#2\ }{\small #3} & {\sffamily\bfseries\small\color{accentdark}#4}\\
 \end{tabular}
\end{tcolorbox}}
\newcommand{\Part}[4]{\par\sbox{\bxPart}{\begin{minipage}{\linewidth}\PartBanner{#1}{#2}{#3}{#4}\end{minipage}}\global\partpendtrue}
\newcommand{\FlushPart}{\ifpartpend\par\addvspace{9pt}\nointerlineskip\copy\bxPart\par\nopagebreak\vspace{3pt}\global\partpendfalse\fi}

% ===================== NHÃN CÂU HỎI =====================
\newcommand{\Qbadge}[1]{\tikz[baseline=(b.base)]\node[fill=accent,text=white,rounded corners=2.4pt,inner xsep=5.2pt,inner ysep=2pt,font=\sffamily\bfseries\small](b){Câu #1};}
\newcommand{\Qpts}[1]{{\sffamily\footnotesize\color{accentdark}(#1\,điểm)}}
% đầu mỗi câu: khoảng cách + giữ chỗ (cần #1 chiều cao); nếu là câu đầu của phần thì cả banner đi cùng câu
\newcommand{\QStartH}[1]{\par
 \ifpartpend
   \addvspace{9pt}\Needspace*{\dimexpr#1+\ht\bxPart+\dp\bxPart+\QBase\relax}%
   \nointerlineskip\copy\bxPart\par\nopagebreak\addvspace{\dimexpr\QBase*3/4\relax}\global\partpendfalse
 \else
   \addvspace{\dimexpr\QBase+\QGap\relax}\Needspace*{#1}%
 \fi}
\newcommand{\Qgap}[1]{\QStartH{#1\baselineskip}}
\newcommand{\Qlab}[2]{\noindent\Qbadge{#1}\,\ifx\relax#2\relax\else\Qpts{#2}\,\fi}

% hình bên cạnh chữ (tỉ lệ \TextRatio)
\newcommand{\SideBySide}[2]{\par\noindent
 \begin{minipage}[t]{\dimexpr\TextRatio\linewidth\relax}\vspace{0pt}#1\end{minipage}\hfill
 \begin{minipage}[t]{\dimexpr\linewidth-\TextRatio\linewidth-0.02\linewidth\relax}\vspace{0pt}\centering\scalebox{\FigScale}{#2}\end{minipage}\par}
\newcommand{\FigBelow}[1]{\par\smallskip\begin{center}\scalebox{\FigScale}{#1}\end{center}\vspace{-2pt}}

% ---- CHẾ ĐỘ TỰ ĐỘNG: đo thật rồi chọn cách xếp gọn nhất, không lãng phí chỗ ----
% \QLayout{auto}{đề bài}{đuôi (phương án / ý đúng sai / ô đáp số) bề ngang đủ}{đuôi bề ngang hẹp}{hình}
%  A: hình bên phải đề bài, đuôi nằm dưới, suốt bề ngang        B: hình bên phải, đuôi nằm cạnh hình (dưới đề bài)
%  C: hình nằm giữa, dưới đề bài (chỉ dùng khi tiết kiệm rõ rệt)
% Hình tự co lại cho vừa (rộng tối đa \FigMaxWr bề ngang, cao tối đa \FigMaxH); cả câu không bị ngắt giữa hai trang.
\newsavebox{\bxFigRaw}\newsavebox{\bxFigC}\newsavebox{\bxFig}\newsavebox{\bxStemN}\newsavebox{\bxStemF}\newsavebox{\bxTailF}\newsavebox{\bxTailN}\newsavebox{\bxLeft}\newsavebox{\bxOut}
\newdimen\qFw \newdimen\qWt \newdimen\qHf \newdimen\qHs \newdimen\qHsf \newdimen\qHtf \newdimen\qHtn \newdimen\qHa \newdimen\qHb \newdimen\qHc \newdimen\qHl \newdimen\qHm \newdimen\qOff
\newcommand{\BoxH}[1]{\dimexpr\ht#1+\dp#1\relax}
\makeatletter\newcommand{\StripPt}[1]{\strip@pt#1}\makeatother
\newcommand{\QTop}[1]{\vtop{\hrule height 0pt\vskip\qOff #1}}
\newcommand{\QLayout}[5]{\par
 \sbox{\bxFigRaw}{\scalebox{\FigScale}{#5}}%
 \qFw=\wd\bxFigRaw \qHf=\BoxH\bxFigRaw \qHm=\dimexpr\FigMaxWr\linewidth\relax \qOff=\FigMaxH\relax
 \ifdim\qFw>0pt\ifdim\qHf>0pt
   \pgfmathsetmacro{\qK}{min(1,\StripPt\qHm/\StripPt\qFw,\StripPt\qOff/\StripPt\qHf)}%
 \else\def\qK{1}\fi\else\def\qK{1}\fi
 \sbox{\bxFig}{\scalebox{\qK}{\copy\bxFigRaw}}%
 % cách C: hình được phép rộng hơn (tối đa 64% bề ngang)
 \qHm=\dimexpr0.64\linewidth\relax
 \ifdim\qFw>0pt\ifdim\qHf>0pt
   \pgfmathsetmacro{\qKc}{min(1,\StripPt\qHm/\StripPt\qFw,\StripPt\qOff/\StripPt\qHf)}%
 \else\def\qKc{1}\fi\else\def\qKc{1}\fi
 \sbox{\bxFigC}{\scalebox{\qKc}{\copy\bxFigRaw}}%
 \qFw=\wd\bxFig \qWt=\dimexpr\linewidth-\qFw-0.035\linewidth\relax
 \sbox{\bxStemN}{\begin{minipage}[t]{\qWt}\vspace{0pt}\noindent#2\par\end{minipage}}%
 \sbox{\bxStemF}{\begin{minipage}[t]{\linewidth}\vspace{0pt}\noindent#2\par\end{minipage}}%
 \sbox{\bxTailF}{\begin{minipage}[t]{\linewidth}\vspace{0pt}#3\end{minipage}}%
 \sbox{\bxTailN}{\begin{minipage}[t]{\qWt}\vspace{0pt}#4\end{minipage}}%
 \qHf=\BoxH\bxFig \qHs=\BoxH\bxStemN \qHsf=\BoxH\bxStemF \qHtf=\BoxH\bxTailF \qHtn=\BoxH\bxTailN
 % A
 \qHa=\qHs \ifdim\qHf>\qHa\qHa=\qHf\fi \ifdim\qHtf>1pt \advance\qHa by 4pt\advance\qHa by\qHtf\fi
 % B
 \qHl=\qHs \ifdim\qHtn>1pt \advance\qHl by 4pt\advance\qHl by\qHtn\fi
 \qHb=\qHl \ifdim\qHf>\qHb\qHb=\qHf\fi
 % C
 \qHc=\qHsf \advance\qHc by 6pt \advance\qHc by\BoxH\bxFigC \ifdim\qHtf>1pt \advance\qHc by 4pt\advance\qHc by\qHtf\fi
 \def\qpick{A}\qHm=\qHa
 \ifdim\qHb<\dimexpr\qHm-0.5cm\relax \def\qpick{B}\qHm=\qHb\fi
 \def\qmode{#1}\def\qmodeAuto{auto}\def\qmodeBelow{below}%
 \ifx\qmode\qmodeBelow \def\qpick{C}\else
  \ifx\qmode\qmodeAuto \ifdim\qHc<\dimexpr\qHm-0.9cm\relax \def\qpick{C}\fi
    \pgfmathparse{(\qK<0.72 && \qKc>\qK+0.2)?1:0}\ifnum\pgfmathresult>0 \def\qpick{C}\fi\fi\fi
 \def\qC{C}\def\qB{B}%
 \ifx\qpick\qC
   \sbox{\bxOut}{\vbox{\hsize=\linewidth\copy\bxStemF\nointerlineskip\vskip6pt
     \hbox to\linewidth{\hfil\copy\bxFigC\hfil}\ifdim\qHtf>1pt\nointerlineskip\vskip4pt\copy\bxTailF\fi}}%
 \else\ifx\qpick\qB
   \sbox{\bxLeft}{\vbox{\copy\bxStemN\ifdim\qHtn>1pt\nointerlineskip\vskip4pt\copy\bxTailN\fi}}%
   \qOff=0pt \ifdim\qHl>\qHf \qOff=\dimexpr(\qHl-\qHf)/2\relax\fi
   \sbox{\bxOut}{\vbox{\hbox to\linewidth{\vtop{\hrule height 0pt\copy\bxLeft}\hfill\QTop{\copy\bxFig}}}}%
 \else
   \qOff=0pt \ifdim\qHs>\qHf \qOff=\dimexpr(\qHs-\qHf)/2\relax\fi
   \sbox{\bxOut}{\vbox{\hbox to\linewidth{\vtop{\hrule height 0pt\copy\bxStemN}\hfill\QTop{\copy\bxFig}}%
     \ifdim\qHtf>1pt\nointerlineskip\vskip4pt\copy\bxTailF\fi}}%
 \fi\fi
 \QStartH{\BoxH\bxOut}\nointerlineskip\copy\bxOut\par}

% ===================== TRẮC NGHIỆM =====================
% nhãn tròn A–D; ở chế độ lời giải thì tròn đặc cho đáp án đúng (\CorrectNum = 1..4)
\newcommand{\optletter}[1]{\ifcase#1\or A\or B\or C\or D\or E\or F\fi}
\newcommand{\optlab}[1]{\tikz[baseline=(o.base)]{%
  \ifsol\ifnum#1=\CorrectNum
    \node[circle,fill=accent,draw=accent,text=white,inner sep=0pt,minimum size=1.2em,font=\sffamily\bfseries\scriptsize](o){\optletter{#1}};%
  \else
    \node[circle,draw=accent!70,text=accentdark,inner sep=0pt,minimum size=1.2em,font=\sffamily\bfseries\scriptsize](o){\optletter{#1}};%
  \fi\else
    \node[circle,draw=accent!70,text=accentdark,inner sep=0pt,minimum size=1.2em,font=\sffamily\bfseries\scriptsize](o){\optletter{#1}};%
  \fi}}
\newcommand{\Opt}[3]{\begin{minipage}[t]{#1}\hangindent=1.75em\hangafter=1\noindent\optlab{#2}\hspace{0.45em}#3\end{minipage}}
% \MCQ{số cột}{A}{B}{C}{D}{số thứ tự đáp án đúng: 1=A, 2=B, 3=C, 4=D}
\newcommand{\MCQ}[6]{\par\smallskip\begingroup\def\CorrectNum{#6}\noindent
 \ifnum#1=4
   \Opt{0.235\linewidth}{1}{#2}\hfill\Opt{0.235\linewidth}{2}{#3}\hfill\Opt{0.235\linewidth}{3}{#4}\hfill\Opt{0.235\linewidth}{4}{#5}\par
 \else\ifnum#1=2
   \Opt{0.47\linewidth}{1}{#2}\hfill\Opt{0.47\linewidth}{2}{#3}\par\vspace{3pt}\noindent
   \Opt{0.47\linewidth}{3}{#4}\hfill\Opt{0.47\linewidth}{4}{#5}\par
 \else
   \Opt{\linewidth}{1}{#2}\par\vspace{2pt}\noindent\Opt{\linewidth}{2}{#3}\par\vspace{2pt}\noindent
   \Opt{\linewidth}{3}{#4}\par\vspace{2pt}\noindent\Opt{\linewidth}{4}{#5}\par
 \fi\fi\endgroup}

% ===================== ĐÚNG / SAI =====================
\newcommand{\TFpill}[2]{\tikz[baseline=(t.base)]\node[rounded corners=6pt,inner xsep=5pt,inner ysep=1.5pt,font=\sffamily\bfseries\scriptsize,text=white,fill=#1](t){#2};}
\newenvironment{TFlist}{\par\smallskip\csname @itempenalty\endcsname=10000 \csname @beginparpenalty\endcsname=10000 \begin{enumerate}[label=\textcolor{accent}{\sffamily\bfseries\alph*)},leftmargin=1.7em,itemsep=2.5pt]}{\end{enumerate}}
\newcommand{\TFi}[2]{\item #1\ifsol\hfill\hspace{6pt}\ifnum#2=1\TFpill{okcol}{Đúng}\else\TFpill{badcol}{Sai}\fi\fi}

% ===================== TRẢ LỜI NGẮN =====================
\newcommand{\ShortBox}[1]{\par\smallskip\noindent\hfill
 {\sffamily\small\bfseries\color{accentdark}Đáp số:}\ %
 \ifsol {\setlength{\fboxsep}{4pt}\fcolorbox{accent}{accentlight}{\sffamily\bfseries\color{accentdark}\ #1\ }}\else
 {\setlength{\fboxsep}{0pt}\setlength{\fboxrule}{0.7pt}\color{accent}\fbox{\rule{0pt}{15pt}\rule{12pt}{0pt}}\hspace{1.5pt}\fbox{\rule{0pt}{15pt}\rule{12pt}{0pt}}\hspace{1.5pt}\fbox{\rule{0pt}{15pt}\rule{12pt}{0pt}}\hspace{1.5pt}\fbox{\rule{0pt}{15pt}\rule{12pt}{0pt}}}\fi\par}

% ===================== TỰ LUẬN / DÒNG KẺ =====================
\newcommand{\Lines}[1]{\ifprac\par\vspace{2pt}{\color{accent!35}\foreach\i in {1,...,#1}{\noindent\rule{\linewidth}{0.4pt}\par\vspace{\LineGap}}}\fi}

% ===================== LỜI GIẢI =====================
\newtcolorbox{solbox}{enhanced,breakable,colback=accentlight,colframe=accentlight,boxrule=0pt,arc=2.5pt,
  left=9pt,right=7pt,top=4pt,bottom=4pt,before skip=5pt,after skip=2pt,
  borderline west={2.4pt}{0pt}{accent},fontupper=\small}
\newcommand{\Sol}[2]{\ifsol\begin{solbox}\ifx\relax#1\relax\else{\sffamily\bfseries\color{accentdark}Đáp án: #1}\ \ \fi{\sffamily\bfseries\scriptsize\color{accent}$\bullet$\,LỜI GIẢI}\par\vspace{2pt}#2\end{solbox}\fi}

% ===================== KẾT THÚC & BẢNG ĐÁP ÁN =====================
\newcommand{\TheEnd}{\FlushPart\par\vspace{10pt}\begin{center}{\color{accent}\rule[0.35ex]{2.2cm}{0.5pt}}\ {\sffamily\bfseries\small\color{accentdark}HẾT}\ {\color{accent}\rule[0.35ex]{2.2cm}{0.5pt}}\\[3pt]
 {\footnotesize\itshape Thí sinh không được sử dụng tài liệu. Giám thị không giải thích gì thêm.}\end{center}}
\newcommand{\KeyTitle}[1]{\par\vspace{5pt}\noindent{\sffamily\bfseries\small\color{accent}#1}\par\vspace{2pt}}
\newcommand{\hc}[1]{{\color{white}\sffamily\bfseries #1}}
\newcommand{\ac}[1]{{\color{accentdark}\sffamily\bfseries #1}}
\newcommand{\AnswerKeyBegin}{\clearpage\setlength{\tabcolsep}{7pt}
 \begin{tcolorbox}[enhanced,colback=accent,colframe=accent,arc=4pt,top=5pt,bottom=5pt]
  \centering{\sffamily\bfseries\Large\color{white}BẢNG ĐÁP ÁN}\ifx\MaDe\empty\else{\sffamily\color{white}\ \ -- \ \ Mã đề \MaDe}\fi
 \end{tcolorbox}}
\renewcommand{\arraystretch}{1.35}
\arrayrulecolor{accent!55}
`;

  // ================= 4. SINH NỘI DUNG =================
  function renderFigure(fig, opts) {
    if (!fig) return '';
    if (fig.tikz) return fig.tikz;
    if (fig.template_id && opts.renderFigure) return opts.renderFigure(fig.template_id, fig.params || {});
    return '';
  }
  function hasFig(q) { return !!(q.figure && (q.figure.tikz || q.figure.template_id)); }

  // chế độ xếp hình: 'auto' (mặc định, TeX tự đo và chọn cách gọn nhất) | 'side' | 'below' (kiểu cũ, cố định)
  function figMode(q, opts) {
    var m = opts.figPos || 'auto';
    return m === 'auto' ? 'auto' : (q.figPos || m);
  }

  // đầu câu hỏi kiểu cũ: khoảng cách + nhãn "Câu n" + đề bài (+ hình bên cạnh hoặc bên dưới)
  function qStart(n, pts, q, opts, type) {
    var head = '\\Qlab{' + n + '}{' + (pts || '') + '}\\ ';
    var fig = hasFig(q) ? renderFigure(q.figure, opts) : '';
    if (!fig) return '\\Qgap{' + (type === 'tf' ? 8 : 4) + '}\n' + head + q.stem + '\n';
    if (figMode(q, opts) === 'below') return '\\Qgap{5}\n' + head + q.stem + '\n\\FigBelow{' + fig + '}\n';
    return '\\Qgap{' + (type === 'tf' ? 14 : 9) + '}\n\\SideBySide{' + head + q.stem + '}{' + fig + '}\n';
  }

  // Một câu hoàn chỉnh = đề bài + hình + "đuôi" (phương án / ý đúng sai / ô đáp số / dòng kẻ).
  // Có hình và ở chế độ tự động -> \QLayout (đo thật, chọn cách xếp gọn nhất). Còn lại -> kiểu cũ.
  function qBlock(n, pts, q, opts, type, tailFull, tailNarrow) {
    var fig = hasFig(q) ? renderFigure(q.figure, opts) : '';
    if (fig && figMode(q, opts) === 'auto') {
      var head = '\\Qlab{' + n + '}{' + (pts || '') + '}\\ ';
      return '\\QLayout{auto}{' + head + q.stem + '}{' + tailFull + '}{' + (tailNarrow == null ? tailFull : tailNarrow) + '}{' + fig + '}\n';
    }
    return qStart(n, pts, q, opts, type) + tailFull + '\n';
  }

  // số cột phương án khi đặt cạnh hình (cột hẹp hơn trang đầy đủ)
  function narrowCols(q, cols) {
    var m = Math.max.apply(null, (q.options || []).map(plainLen));
    if (cols === 4) return m <= 7 ? 4 : m <= 16 ? 2 : 1;
    if (cols === 2) return m <= 16 ? 2 : 1;
    return cols;
  }
  function mcqTail(q, cols) {
    return '\\MCQ{' + cols + '}{' + q.options.slice(0, 4).join('}{') + '}{' + (LET.indexOf(q.answer) + 1) + '}';
  }

  function renderMCQ(q, n, pts, opts) {
    var cols = q.cols || autoCols(q.options);
    var s = qBlock(n, pts, q, opts, 'mcq', mcqTail(q, cols), mcqTail(q, q.cols ? cols : narrowCols(q, cols)));
    if (q.solution) s += '\\Sol{' + q.answer + '}{' + q.solution + '}\n';
    return s;
  }
  function renderTF(q, n, pts, opts) {
    var tail = '\\begin{TFlist}\n' + q.items.map(function (it) { return '\\TFi{' + it.text + '}{' + (it.truth ? 1 : 0) + '}'; }).join('\n') + '\n\\end{TFlist}';
    var s = qBlock(n, pts, q, opts, 'tf', tail, tail);
    if (q.solution) {
      var ans = q.items.map(function (it, i) { return 'abcd'[i] + ') ' + (it.truth ? 'Đúng' : 'Sai'); }).join(';\\ ');
      s += '\\Sol{' + ans + '}{' + q.solution + '}\n';
    }
    return s;
  }
  function renderShort(q, n, pts, opts) {
    var tail = '\\ShortBox{' + q.answer + '}';
    var s = qBlock(n, pts, q, opts, 'short', tail, tail);
    if (q.solution) s += '\\Sol{' + q.answer + '}{' + q.solution + '}\n';
    return s;
  }
  function renderEssay(q, n, pts, opts) {
    var tail = '\\Lines{' + (q.lines || 5) + '}';
    var s = qBlock(n, pts, q, opts, 'essay', tail, tail);
    if (q.solution) s += '\\Sol{' + (q.answer || '') + '}{' + q.solution + '}\n';
    return s;
  }

  var PART_DEFAULT = {
    mcq:   { title: 'Câu trắc nghiệm nhiều phương án lựa chọn.', instr: 'Mỗi câu hỏi thí sinh chỉ chọn một phương án.' },
    tf:    { title: 'Câu trắc nghiệm đúng sai.', instr: 'Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.' },
    short: { title: 'Câu trắc nghiệm trả lời ngắn.', instr: 'Thí sinh điền đáp số vào ô trả lời.' },
    essay: { title: 'Tự luận.', instr: 'Trình bày lời giải đầy đủ.' }
  };
  var ROMAN = ['I', 'II', 'III', 'IV', 'V'];

  function renderBody(exam, opts) {
    var out = [], key = [], counter = 0;
    var showPts = opts.showPoints;
    exam.parts.forEach(function (p, pi) {
      var d = PART_DEFAULT[p.type] || PART_DEFAULT.essay, qs = p.questions, nq = qs.length;
      var title = p.title || d.title, instr = p.instr;
      if (!instr) instr = 'Thí sinh trả lời từ câu ' + (opts.numbering === 'continue' ? counter + 1 : 1) + ' đến câu ' + (opts.numbering === 'continue' ? counter + nq : nq) + '. ' + d.instr;
      var ptsTxt = p.points != null ? fmtNum(p.points) + ' điểm' : '';
      out.push('\\Part{' + (ROMAN[pi] || pi + 1) + '}{' + title + '}{' + instr + '}{' + ptsTxt + '}');
      var per = p.points != null && nq ? p.points / nq : null;
      var keyRow = { type: p.type, items: [] };
      qs.forEach(function (q, qi) {
        var n = opts.numbering === 'continue' ? ++counter : qi + 1;
        var pts = '';
        if (showPts === 'all' || (showPts !== false && p.type === 'essay')) pts = q.points != null ? fmtNum(q.points) : (per != null ? fmtNum(per) : '');
        var f = { mcq: renderMCQ, tf: renderTF, short: renderShort, essay: renderEssay }[p.type] || renderEssay;
        out.push(f(q, n, pts, opts));
        keyRow.items.push({ n: n, q: q });
      });
      key.push(keyRow);
    });
    return { body: out.join('\n'), key: key };
  }

  function pad(arr, k) { var a = arr.slice(); while (a.length < k) a.push(''); return a; }
  function renderAnswerKey(key) {
    var s = '\\AnswerKeyBegin\n';
    key.forEach(function (part, pi) {
      var label = 'Phần ' + (ROMAN[pi] || pi + 1);
      if (part.type === 'mcq' || part.type === 'short') {
        var per = part.type === 'mcq' ? 12 : 6;
        s += '\\KeyTitle{' + label + (part.type === 'mcq' ? ' – Trắc nghiệm nhiều phương án' : ' – Trả lời ngắn') + '}\n';
        for (var i = 0; i < part.items.length; i += per) {
          var seg = part.items.slice(i, i + per), k = seg.length;
          var cell = part.type === 'mcq' ? 'c' : '>{\\centering\\arraybackslash}m{1.9cm}';
          s += '\\begin{tabular}{|c|' + (cell + '|').repeat(k) + '}\\hline\n';
          s += '\\rowcolor{accent}\\hc{Câu} & ' + seg.map(function (x) { return '\\hc{' + x.n + '}'; }).join(' & ') + ' \\\\\\hline\n';
          s += '\\ac{Đáp án} & ' + seg.map(function (x) { return '\\ac{' + x.q.answer + '}'; }).join(' & ') + ' \\\\\\hline\n\\end{tabular}\\par\\vspace{4pt}\n';
        }
      } else if (part.type === 'tf') {
        s += '\\KeyTitle{' + label + ' – Đúng / Sai}\n\\begin{tabular}{|c|c|c|c|c|}\\hline\n\\rowcolor{accent}\\hc{Câu} & \\hc{a)} & \\hc{b)} & \\hc{c)} & \\hc{d)} \\\\\\hline\n';
        part.items.forEach(function (x) {
          s += '\\ac{' + x.n + '} & ' + x.q.items.slice(0, 4).map(function (it) { return it.truth ? '\\textcolor{okcol}{\\sffamily\\bfseries Đúng}' : '\\textcolor{badcol}{\\sffamily\\bfseries Sai}'; }).join(' & ') + ' \\\\\\hline\n';
        });
        s += '\\end{tabular}\\par\\vspace{4pt}\n';
      }
    });
    return s;
  }

  function buildDocument(exam, o) {
    o = o || {};
    var opts = {
      renderFigure: o.renderFigure || (root.FigureLibrary && root.FigureLibrary.render),
      numbering: o.numbering || 'restart',
      showPoints: o.showPoints === undefined ? 'essay' : o.showPoints,
      figPos: o.figPos
    };
    var b = renderBody(exam, opts);
    var mode = o.mode || 'exam';
    var doc = buildPreamble({
      theme: o.theme, mode: mode, meta: exam.meta, figurePrelude: o.figurePrelude || (root.FigureLibrary && root.FigureLibrary.PRELUDE),
      qBase: o.qBase, qGap: o.qGap, textRatio: o.textRatio, figScale: o.figScale, figMaxH: o.figMaxH, lineGap: o.lineGap
    });
    doc += '\n\\begin{document}\n\\MakeTitle\n\n' + b.body + '\n\\TheEnd\n';
    if (o.answerKey !== false && mode === 'solution') doc += '\n' + renderAnswerKey(b.key);
    doc += '\\end{document}\n';
    return doc;
  }

  var api = { THEMES: THEMES, buildPreamble: buildPreamble, buildDocument: buildDocument, esc: esc, autoCols: autoCols, plainLen: plainLen };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ExamTemplate = api;
})(typeof window !== 'undefined' ? window : globalThis);
