import os
import re

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
KENNEY = os.path.expanduser('~/.cache/broodmother/kenney-1bit/colored-transparent_packed.png')
OUT = os.path.join(ROOT, 'img', 'gta-icons.png')

KENNEY_TILES = {
    'aegis': (4, 37, '#ffd24a'), 'pharmacy': (10, 43, '#39d36a'), 'bus': (0, 46, None), 'car': (0, 43, None),
    'bed': (8, 6, None), 'book': (5, 45, None), 'scroll': (15, 33, None), 'gear': (16, 45, None),
    'strip': (10, 39, '#ff4fb8'),
}

DRAWN = {
    'star': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e'}, [
        '................', '.......Yy.......', '......Yyyy......', '......Yyyy......', '.....Yyyyyy.....', '.YYYYyYYyyyYYYy.',
        '.yyyyyYyyyyyyyo.', '..yyyyyyyyyyyo..', '...yyyyyyyyyo...', '....Yyyyyyyo....', '....Yyyyyyyo....', '...Yyyyooyyyo...',
        '...Yyoo..yyyo...', '..Yyo......yyo..', '..yo........yo..', '................']),
    'sun': ({'y': '#ffd24a'}, [
        '................', '.......yy.......', '..y....yy....y..', '...y........y...', '......yyyy......', '.....yyyyyy.....',
        '....yyyyyyyy....', 'yy..yyyyyyyy..yy', 'yy..yyyyyyyy..yy', '....yyyyyyyy....', '.....yyyyyy.....', '......yyyy......',
        '...y........y...', '..y....yy....y..', '.......yy.......', '................']),
    'rain': ({'c': '#c8ccd8', 'b': '#5ab0ff'}, [
        '................', '................', '......ccc.......', '....ccccccc.....', '...cccccccccc...', '.cccccccccccccc.',
        '.cccccccccccccc.', '..cccccccccccc..', '................', '...b...b...b....', '..b...b...b.....', '................',
        '....b...b...b...', '...b...b...b....', '................', '................']),
    'storm': ({'c': '#9aa0b0', 'y': '#ffd24a'}, [
        '................', '................', '......ccc.......', '....ccccccc.....', '...cccccccccc...', '.cccccccccccccc.',
        '.cccccccccccccc.', '..cccccccccccc..', '........yy......', '.......yy.......', '......yyyyy.....', '........yy......',
        '.......yy.......', '......y.........', '................', '................']),
    'snow': ({'B': '#b8dcff', 'b': '#4aa3ff', 'h': '#f2f2f5'}, [
        '................', '.......hB.......', '.....B.hb.B.....', '.....BBBBBB.....', '..B....hb....B..', '.BBB...hb...hBB.',
        '..hBB..hb..hBb..', '.hBBBhhBBhhBBBb.', '.hBBBbbBBbbBBBb.', '..hBb..hb..BBb..', '.BBb...hb...BBB.', '..B....hb....B..',
        '.....BBBBBB.....', '.....B.hb.B.....', '.......Bb.......', '................']),
    'fog': ({'g': '#b8bcc8'}, [
        '................', '................', '................', '..gggggggggg....', '................', '....gggggggggggg',
        '................', '.gggggggggg.....', '................', '...gggggggggggg.', '................', '..ggggggggg.....',
        '................', '................', '................', '................']),
    'moon': ({'m': '#e4ecff'}, [
        '................', '......mmmm......', '....mmmmm.......', '...mmmmm........', '..mmmmm.........', '..mmmm..........',
        '.mmmmm..........', '.mmmmm..........', '.mmmmm..........', '.mmmmmm.........', '..mmmmmm.......m', '..mmmmmmm....mm.',
        '...mmmmmmmmmmm..', '....mmmmmmmmm...', '......mmmmm.....', '................']),
    'radio': ({'r': '#c8c8d0'}, [
        '................', '...........r....', '............r...', '.............r..', '.rrrrrrrrrrrrrr.', '.rrrrrrrrrrrrrr.',
        '.rr....rrrrrrrr.', '.r......rrrrrrr.', '.r......rr...rr.', '.r......rr...rr.', '.r......rrrrrrr.', '.rr....rrrrrrrr.',
        '.rrrrrrrrrrrrrr.', '.rr..........rr.', '................', '................']),
    'tire': ({'S': '#e6e8f0', 's': '#9aa0b0', 'z': '#5c6070', 'h': '#f2f2f5', 'k': '#2a2a36'}, [
        '................', '................', '......ssss......', '....sszzzzzz....', '...szzzzzzzzz...', '...szzhhhSzzz...',
        '..szzhSSSSSszz..', '..szzhSkkSsszz..', '..szzhSkkSsszz..', '..szzSSSSSsszz..', '...szzSsssszz...', '...zzzsssszzz...',
        '....zzzzzzzz....', '......zzzz......', '................', '................']),
    'race': ({'S': '#e6e8f0', 's': '#9aa0b0', 'z': '#5c6070', 'h': '#f2f2f5'}, [
        '................', '.Sz.............', '.Szhhzzhhzzhhzz.', '.SzhSzzSSzzSSzz.', '.SzzzSSzzSSzzSs.', '.SzzzSSzzSSzzSs.',
        '.SzhSzzSSzzSSzz.', '.SzhSzzSSzzSSzz.', '.SzzzSSzzSSzzSs.', '.Szzzsszzsszzss.', '.Sz.............', '.Sz.............',
        '.Sz.............', '.Sz.............', '.zz.............', '................']),
    'mvd': ({'y': '#ffd23f', 'o': '#c99a1e', 'B': '#b8dcff', 'b': '#4aa3ff', 'n': '#2a6fc0'}, [
        '................', '..BBBBBBBBBBBb..', '..Bbbbbbbbbbbn..', '..Bbbbbyybbbbn..', '..Bbbbyyyybbbn..', '..Byyyyyyyyyyn..',
        '..Bbyyyyyyyobn..', '..Bbbyyyyyobbn..', '..Bbbyyooyobbn..', '..bbyyobbyyybn..', '...byobbbbyyn...', '....bbbbbbbn....',
        '.....bbbbbn.....', '......bbbn......', '.......bn.......', '................']),
    'pin': ({'P': '#ffb3de', 'p': '#ff4fb8', 'q': '#b8307f', 'k': '#2a2a36'}, [
        '................', '......PPPp......', '....PPpppppp....', '...Pppppppppp...', '...Ppppkkpppp...', '..Ppppkkkkpppp..',
        '..Ppppkkkkpppq..', '..Pppppkkppppq..', '..pppppppppppq..', '...pppppppppq...', '...pppppppppq...', '....pppppppq....',
        '.....pppppq.....', '......pppq......', '.......pq.......', '................']),
    'sunset': ({'o': '#ff8a5c', 'p': '#ff4fb8', 'y': '#ffd24a'}, [
        '................', '................', '................', '......yyyy......', '....yyyyyyyy....', '...oyyyyyyyyo...',
        '..oooooooooooo..', '..oooooooooooo..', '.oooooooooooooo.', 'pppppppppppppppp', '................', '..pppppppppppp..',
        '................', '....pppppppp....', '................', '................']),
    'barrier': ({'r': '#ff4a4a', 'm': '#b8323a', 'S': '#e6e8f0', 's': '#9aa0b0', 'z': '#5c6070'}, [
        '................', '................', '................', '.SSSs...........', '.SsszrrSSrrSSrr.', '.SsszrrSSrrSSrr.',
        '.SsszrrSSrrSSrr.', '.Ssszmmssmmssmm.', '.Sssz.......Ss..', '..Sz........Sz..', '..Sz........Sz..', '..Sz........Sz..',
        '..Sz........Sz..', '.szzz......szzz.', '................', '................']),
    'license': ({'P': '#ffb3de', 'p': '#ff4fb8', 'q': '#b8307f', 'S': '#e6e8f0', 's': '#9aa0b0'}, [
        '................', '................', '................', '..PPPPPPPPPPPp..', '.Pppppppppppppp.', '.PpSSSSpppppppq.',
        '.PpSssSpqqqqqpq.', '.PpSssSpppppppq.', '.PpSSSSpqqqqqpq.', '.Ppsssspppppppq.', '.Ppsssspqqqpppq.', '.pppppppppppppq.',
        '..pqqqqqqqqqqq..', '................', '................', '................']),
    'meteor': ({'y': '#ffd23f', 'S': '#e6e8f0', 's': '#9aa0b0', 'z': '#5c6070', 'a': '#ff9a3c'}, [
        '................', '.............a..', '...........aaa..', '.........aayya..', '........ayyya...', '.....aaayyya....',
        '....SSSSsyya....', '...Sssssssya....', '..Sssssssssa....', '..Ssszssssz.....', '..Sszzsszsz.....', '..ssssszzsz.....',
        '...ssssssz......', '....szzzz.......', '................', '................']),
    'bolt': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e'}, [
        '................', '.......YYYYYYy..', '......Yyyyyyo...', '......YyYYyyo...', '.....YyyYyyo....', '.....Yyyyyo.....',
        '..YYYyyyyyyYYy..', '..yooyyyyyyyo...', '.....Yyyyyyo....', '.....Yyyyyo.....', '.....Yyyyo......', '....Yyyyo.......',
        '....Yyyo........', '....Yyo.........', '....yo..........', '................']),
    'shawarma': ({'r': '#ff4a4a', 'g': '#39d353', 'E': '#fff6e0', 'e': '#e8dcc0', 'c': '#a8987a'}, [
        '................', '.........gr.....', '........rggr....', '.......Eegrgg...', '......Eeeeggrg..', '.....Eeeeeerggr.',
        '....Eeeeeeeegrg.', '...Eeeeeeeeeeg..', '..Eeeeceeeeec...', '..Eeeceeceec....', '..Eeceeceec.....', '..eeeeceec......',
        '...eeeeec.......', '....eccc........', '................', '................']),
    'gres': ({'r': '#ff4a4a', 'S': '#e6e8f0', 's': '#9aa0b0', 'z': '#5c6070', 'h': '#f2f2f5'}, [
        '................', '...rrr....rrr...', '...rrr....rrr...', '...hSs....hSs...', '...hSs....hSs...', '...rrr....rrr...',
        '...rrr....rrr...', '...hSs....hSs...', '...Sss....Sss...', '..SSSSSSSSSSSs..', '.Ssssssssssssss.', '.Sszzsszzsszzsz.',
        '.Sszzsszzsszzsz.', '.Sssssssssssssz.', '.szzzzzzzzzzzzz.', '................']),
    'ozon': ({'B': '#b8dcff', 'b': '#4aa3ff', 'n': '#2a6fc0', 'S': '#e6e8f0'}, [
        '................', '................', '...BBBBBBBBBb...', '..Bbbbbbbbbbbb..', '..BbbbSSSSbbbn..', '..BbbSSSSSSbbn..',
        '..BbbSSbbSSbbn..', '..BbbSSbbSSbbn..', '..BbbSSbbSSbbn..', '..BbbSSbbSSbbn..', '..BbbSSSSSSbbn..', '..BbbbSSSSbbbn..',
        '..bbbbbbbbbbbn..', '...bnnnnnnnnn...', '................', '................']),
    'wb': ({'V': '#e0c8ff', 'v': '#b07cff', 'u': '#7448b8', 'S': '#e6e8f0'}, [
        '................', '................', '...VVVVVVVVVv...', '..Vvvvvvvvvvvv..', '..Vvvvvvvvvvvu..', '..VSvvvSvSSvvu..',
        '..VSvvvSvSvSvu..', '..VSvSvSvSSvvu..', '..VSvSvSvSvSvu..', '..VSvSvSvSvSvu..', '..VvSvSvvSSvvu..', '..Vvvvvvvvvvvu..',
        '..vvvvvvvvvvvu..', '...vuuuuuuuuu...', '................', '................']),
    'amber': ({'E': '#fff6e0', 'e': '#e8dcc0', 'c': '#a8987a', 's': '#9aa0b0', 'z': '#5c6070'}, [
        '................', '..EE............', '..EeE...........', '..Eeee.zz.zz....', '..Eeeezzszzszz..', '..Eeezszzzszzz..',
        '..EEEEEEEEEEEe..', '...eeeeeeeeec...', '...eccecceeec...', '....eeeeeeec....', '....ecceccec....', '.....eeeeec.....',
        '.....ecceec.....', '......eeec......', '.......ec.......', '................']),
    'kb': ({'r': '#ff4a4a', 'm': '#b8323a', 'S': '#e6e8f0', 's': '#9aa0b0', 'h': '#f2f2f5'}, [
        '................', '......rrrr......', '......rrrm......', '......rmmm......', '.......hS.......', '.....hhSSSS.....',
        '....hSSSSSSS....', '...hSSSSSSSSS...', '...hrrrrrrrrs...', '...hrrSrrSrms...', '...hrSrSSrSms...', '...hrrSrrSrms...',
        '...hrmmmmmmms...', '...hSSSSSSSSs...', '...Ssssssssss...', '................']),
    'uschool': ({'r': '#e0302a', 'w': '#ffffff', 'k': '#1a1a24'}, [
        '................', '.......rr.......', '......rrrr......', '......rwwr......', '.....rwwwwr.....', '.....rwwwwr.....',
        '....rwkwwkwr....', '....rwkwwkwr....', '...rwwwkkkwwr...', '...rwwwwwkwwr...', '..rwwwwwwkwwwr..', '..rwwwwwkkwwwr..',
        '.rwwwwwwwwwwwwr.', '.rrrrrrrrrrrrrr.', '................', '................']),
    'xtwo': ({'Y': '#fff2a8', 'o': '#c99a1e', 'y': '#ffd23f'}, [
        '................', '................', '.........YYYYy..', '........Yyooyyy.', '........Yo..Yyo.', '........yo..Yyo.',
        '.Yy..Yy.....Yyo.', '.yo..Yo....Yyyo.', '..yYYo....Yyyo..', '...Yo....Yyyo...', '...Yo...Yyyo....', '..Yooy..Yyo.....',
        '.Yo..Yy.YyyYYYy.', '.yo..yo.yoooooo.', '................', '................']),
    'card': ({'B': '#b8dcff', 'b': '#4aa3ff', 'n': '#2a6fc0', 'o': '#c99a1e', 'y': '#ffd23f'}, [
        '................', '................', '................', '..BBBBBBBBBBBb..', '.Bbbbbbbbbbbbbb.', '.Bbbbbbbbbbbbbn.',
        '.Bbyyyobbbbbbbn.', '.Bbyoyobbbbbbbn.', '.Bboooobbbbbbbn.', '.Bbbbbbbbbbbbbn.', '.Bbnnnbnnnbnnbn.', '.bbbbbbbbbbbbbn.',
        '..bnnnnnnnnnnn..', '................', '................', '................']),
    'kidney': ({'R': '#ffa8a8', 'c': '#a8987a', 'e': '#e8dcc0', 'm': '#b8323a', 'r': '#ff4a4a'}, [
        '................', '....RRRr........', '...Rrrrrrr......', '..Rrrrrrrrr.....', '..RrRRrrrrm.....', '..RrRrrrrm......',
        '..Rrrrrrm.......', '..Rrrrrmeec.....', '..Rrrrrrr.ec....', '..Rrrrrrrr.ec...', '..Rrrrrrrrr.ec..', '..rrrrrrrrm.ec..',
        '...rrrrrmm..ec..', '....rmmm....ec..', '............ec..', '................']),
    'sock': ({'S': '#e6e8f0', 'h': '#f2f2f5', 'k': '#2a2a36', 'r': '#ff4a4a', 's': '#9aa0b0', 'z': '#5c6070'}, [
        '................', '...hhhhhS.......', '...rrrrrr.......', '...hSSSSs.......', '...Ssssss.......', '...SSSSSs.......',
        '...Sssssz.......', '...Sssssss......', '..Sssssssss.....', '..Ssssssssss....', '..rrsssssssrr...', '..rrssskkssrrr..',
        '...rrssssssrrr..', '....rrzzzzrrr...', '................', '................']),
    'gold': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e'}, [
        '................', '................', '......YYYY......', '....YYyyyyyy....', '...Yyyooooyyy...', '...Yyoyyyyoyy...',
        '..Yyoyyooyyoyo..', '..Yyoyyooyyoyo..', '..Yyoyyooyyoyo..', '..Yyoyyooyyoyo..', '...yyoyyyyoyo...', '...yyyooooyyo...',
        '....yyyyyyoo....', '......oooo......', '................', '................']),
    'votes': ({'B': '#b8dcff', 'b': '#4aa3ff', 'n': '#2a6fc0'}, [
        '................', '................', '................', '....BBBBBBbb....', '...BBBBBBBbbb...', '..BBBBBBBBbbbb..',
        '.bbbbbbbbbbbbbb.', '.bbbbbbBBnnnnnn.', '..bbbbbBBnnnnn..', '...bbbbBBnnnn...', '....bbbBBnnn....', '.....bbBBnn.....',
        '......bBBn......', '.......BB.......', '................', '................']),
    'heart': ({'R': '#ffa8a8', 'r': '#ff4a4a', 'm': '#b8323a'}, [
        '................', '................', '................', '..RRRr....RRRr..', '.Rrrrrr..Rrrrrr.', '.RrRRrrRRrrrrrm.',
        '.RrRrrrrrrrrrrm.', '.rrrrrrrrrrrrrm.', '..rrrrrrrrrrrm..', '...rrrrrrrrrm...', '....rrrrrrrm....', '.....rrrrrm.....',
        '......rrrm......', '.......rm.......', '................', '................']),
    'skull': ({'E': '#fff6e0', 'e': '#e8dcc0', 'c': '#a8987a', 'k': '#2a2a36'}, [
        '................', '................', '.....EEEEEe.....', '...EEeeeeeeee...', '..Eeeeeeeeeeee..', '..Eeeeeeeeeeec..',
        '..Eekkkeekkkec..', '..Ekkkkeekkkkc..', '..Ekkkkeekkkkc..', '..eekkeeeekkec..', '...eeeekkeeec...', '....Eeeeeeec....',
        '....Eekeekec....', '....eccccccc....', '................', '................']),
    'cards': ({'r': '#ff4a4a', 'm': '#b8323a', 'h': '#f2f2f5', 'S': '#e6e8f0', 's': '#9aa0b0'}, [
        '................', '.......hhhhhhh..', '......SssssSSSS.', '...........hSSs.', '..hhhhhhh..hrSs.', '.hSSSSSSSS.hmSs.',
        '.hSSSSSSSs.hSSs.', '.hSSSSSSSs.hSSs.', '.hSrrSrrSs.hSSs.', '.hSrrrrmSs.hSSs.', '.hSSrrmSSs.hSSs.', '.hSSSmSSSs.Sss..',
        '.hSSSSSSSs......', '.SSSSSSSSs......', '..sssssss.......', '................']),
    'chest': ({'W': '#d9a066', 'w': '#a0673a', 'x': '#6b3f20', 'y': '#ffd23f', 'o': '#c99a1e', 'k': '#2a2a36'}, [
        '................', '................', '..WyyWWWWWWyyw..', '.Wwyowwwwwwyoww.', '.Wwyowwwwwwyowx.', '.wxyoxxxxxxyoxx.',
        '.yyyyyyyyyyyyyy.', '.WWyoWykkoWyoWw.', '.Wwyowykkowyowx.', '.Wwyowyooowyowx.', '.Wwyowwwwwwyowx.', '.Wwyowwwwwwyowx.',
        '.wxyoxxxxxxyoxx.', '................', '................', '................']),
    'trophy': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e'}, [
        '................', '................', '...YYYYYYYYYy...', '.YYYooooooooyyy.', '.Y.YyYYyyyyyo.o.', '.Y.YyYyyyyyyo.o.',
        '.yooyyyyyyyyooo.', '....yyyyyyyo....', '.....yyyyyo.....', '......yyyo......', '.......Yo.......', '.......Yo.......',
        '.....YYyyYy.....', '....Yyyyyyyy....', '....yooooooo....', '................']),
    'crown': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e', 'r': '#ff4a4a', 'b': '#4aa3ff'}, [
        '................', '................', '.Yy....Yy....Yy.', '.Yy...Yyyy...Yo.', '.Yyy..Yyyo..Yyo.', '.Yyyy.Yyyo.Yyyo.',
        '.YyyyYyyyyYyyyo.', '.Yyyyyyyyyyyyyo.', '.yooooooooooooo.', '.YYYYYYYYYYYYYy.', '.Yyrryybbyyrryo.', '.Yyrryybbyyrryo.',
        '.yooooooooooooo.', '................', '................', '................']),
    'bottle': ({'G': '#a8f0b0', 'g': '#39d353', 'f': '#1f8f3a'}, [
        '................', '......GGGg......', '......Gggf......', '......Gggf......', '......Gggf......', '.....Gggggg.....',
        '....Gggggggg....', '....GgGGgggf....', '....GgGggggf....', '....Gggggggf....', '....Gggggggf....', '....Gggggggf....',
        '....Gggggggf....', '....Gggggggf....', '....gfffffff....', '................']),
    'hourglass': ({'y': '#ffd23f', 'o': '#c99a1e', 'B': '#b8dcff', 'W': '#d9a066', 'x': '#6b3f20'}, [
        '................', '..WWWWWWWWWWWW..', '..xxxxxxxxxxxx..', '...W.BBBBBB.x...', '...W.yyyyyy.x...', '...W..yyyo..x...',
        '...W...yo...x...', '...W...yo...x...', '...W...BB...x...', '...W..ByyB..x...', '...W.ByyyyB.x...', '...W.yooooy.x...',
        '..WWWWWWWWWWWW..', '..xxxxxxxxxxxx..', '................', '................']),
    'apple': ({'R': '#ffa8a8', 'r': '#ff4a4a', 'm': '#b8323a', 'g': '#39d353', 'f': '#1f8f3a'}, [
        '................', '..........gg....', '........gggf....', '.......f.gf.....', '...RRRRf.RRRr...', '..RrrrrRRrrrrr..',
        '..RrRRrrrrrrrm..', '..RrRrrrrrrrrm..', '..Rrrrrrrrrrrm..', '..Rrrrrrrrrrrm..', '..Rrrrrrrrrrrm..', '..rrrrrrrrrrrm..',
        '...rrrrmmrrrm...', '....rmm..mmm....', '................', '................']),
    'target': ({'R': '#ffa8a8', 'r': '#ff4a4a', 'm': '#b8323a', 'S': '#e6e8f0'}, [
        '................', '................', '......RRRR......', '....RRrrrrrr....', '...RrrSSSSrrr...', '...RrSSSSSSrr...',
        '..RrSSSrrSSSrm..', '..RrSSrrrrSSrm..', '..RrSSrrrmSSrm..', '..RrSSSmmSSSrm..', '...rrSSSSSSrm...', '...rrrSSSSrrm...',
        '....rrrrrrmm....', '......mmmm......', '................', '................']),
    'spider': ({'r': '#ff4a4a', 'V': '#e0c8ff', 'v': '#b07cff', 'u': '#7448b8'}, [
        '................', '...V........u...', '....V......u....', '...V.V.Vv.u.u...', '..V.VVVrrvuu.u..', '.V....vuuu....u.',
        '..VV...Vv...uu..', '..V.VVVvvvuu.u..', '.V...Vvvvvv...u.', '.V.VVVvvvvuuu.u.', '...V.Vvvvvu.u...', '..V..vvvvvu..u..',
        '..V...vuuu...u..', '..V..........u..', '................', '................']),
    'flag': ({'R': '#ffa8a8', 'r': '#ff4a4a', 'm': '#b8323a', 'W': '#d9a066', 'x': '#6b3f20'}, [
        '................', '..Wx............', '..WxRRRRR.......', '..WxRrrrrRRR....', '..WxRrrrrrrrRRr.', '..WxRrrrrrrrrrm.',
        '..WxRrrrrrrrrrm.', '..WxRrrrrrrrrrm.', '..Wxrmmmrrrrrm..', '..Wx....mmmmm...', '..Wx............', '..Wx............',
        '..Wx............', '..Wx............', '..xx............', '................']),
    'passport': ({'y': '#ffd23f', 'o': '#c99a1e', 'R': '#ffa8a8', 'r': '#ff4a4a', 'm': '#b8323a'}, [
        '................', '................', '...RRRRRRRRRr...', '...Rrrrrrrrrm...', '...Rryryyryrm...', '...Rryyyyyorm...',
        '...Rrryyyorrm...', '...Rrrryorrrm...', '...Rrrrrrrrrm...', '...Rryyyyyyrm...', '...Rrrrrrrrrm...', '...Rryyyyyyrm...',
        '...Rrrrrrrrrm...', '...rmmmmmmmmm...', '................', '................']),
    'gun': ({'S': '#e6e8f0', 's': '#9aa0b0', 'z': '#5c6070', 'w': '#a0673a', 'x': '#6b3f20'}, [
        '................', '................', '..S.........Ss..', '.SsSSSSSSSSSsss.', '.Sssssssssssssz.', '.Sssssssssssssz.',
        '.szzzzzssssszzz.', '..wwwwwsszzz....', '..wwwwx.s..s....', '..wwwwx..sss....', '.wwwwx..........', '.wwwwx..........',
        '.wwwwx..........', '.wxxxx..........', '................', '................']),
    'cheese': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e', 'O': '#8a6a10'}, [
        '................', '................', '................', '...........YYY..', '........YYYYYy..', '.....YYYYooYYy..',
        '..YYYyyyyyyyyy..', '.yyyyyyyyyyyyyy.', '.yyOOyyyyyOyyyo.', '.yyOOyyOyyyyyOo.', '.yyyyyyyyyOOyyo.', '.yyyyyOyyyOOyyo.',
        '.yooooooooooooo.', '................', '................', '................']),
    'seven': ({'R': '#ffa8a8', 'r': '#ff4a4a', 'm': '#b8323a'}, [
        '................', '..RRRRRRRRRRRr..', '..Rrrrrrrrrrrm..', '..Rrrmmmmrrrrm..', '..Rrm....Rrrm...', '..rm.....Rrrm...',
        '........Rrrm....', '........Rrrm....', '.......Rrrm.....', '.......Rrrm.....', '......Rrrm......', '......Rrrm......',
        '.....Rrrm.......', '.....Rrrm.......', '.....rmmm.......', '................']),
    'statue': ({'y': '#ffd23f', 'S': '#e6e8f0', 's': '#9aa0b0', 'z': '#5c6070'}, [
        '................', '......Ss.....Ss.', '.....Ssss...Sz..', '.....Sssz..Sz...', '......Sz..Sz....', '....SSssSSzz....',
        '....Sssssz......', '....Sssssz......', '.....Sszz.......', '.....sz.ss......', '..sssssssssssz..', '...sssssssssz...',
        '...szzyyyyzzz...', '...zzzzzzzzzz...', '..zzzzzzzzzzzz..', '................']),
    'cross': ({'r': '#ff4a4a', 'm': '#b8323a', 'S': '#e6e8f0', 's': '#9aa0b0', 'h': '#f2f2f5'}, [
        '................', '................', '.....hhhhhS.....', '.....hrrrrs.....', '.....hrrrms.....', '..hhhSrrrmShhS..',
        '..hrrrrrrrrrrs..', '..hrrrrrrrrrms..', '..hrrrrrrrrrms..', '..hrmmrrrrmmms..', '..SssSrrrmSsss..', '.....hrrrms.....',
        '.....hrmmms.....', '.....Ssssss.....', '................', '................']),
    'spina': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e'}, [
        '................', '................', '......YYYY......', '....YYyyyyyy....', '...Yyyooooyyy...', '...Yyoyyyyoyy...',
        '..Yyoyyooyyoyo..', '..Yyoyyooyyoyo..', '..Yyoyyooyyoyo..', '..Yyoyyooyyoyo..', '...yyoyyyyoyo...', '...yyyooooyyo...',
        '....yyyyyyoo....', '......oooo......', '................', '................']),
    'spinb': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e'}, [
        '................', '................', '......YYYY......', '.....YoYyyy.....', '.....YoYyyy.....', '....YoYyyyyy....',
        '....YoYyooyo....', '....YoYyooyo....', '....YoYyooyo....', '....YoYyooyo....', '....yoyyyyyo....', '.....yoyyyo.....',
        '.....yoyyyo.....', '......oooo......', '................', '................']),
    'spinc': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e'}, [
        '................', '................', '.......YY.......', '......Yyyy......', '......Yyyo......', '......Yyyo......',
        '......Yyyo......', '......Yyyo......', '......Yyyo......', '......Yyyo......', '......Yyyo......', '......Yyyo......',
        '......yyyo......', '.......oo.......', '................', '................']),
    'spind': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e'}, [
        '................', '................', '......YYYY......', '.....YyyyYy.....', '.....YyyyYy.....', '....YyyyyyYy....',
        '....YyooyoYo....', '....YyooyoYo....', '....YyooyoYo....', '....YyooyoYo....', '....yyyyyoYo....', '.....yyyoYo.....',
        '.....yyyoYo.....', '......oooo......', '................', '................']),
    'twinka': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e', 'h': '#f2f2f5'}, [
        '................', '.......Yy.......', '......Yyyy......', '......Yyyy......', '.....YyYyyy.....', '.YYYYyYhYyyYYYy.',
        '.yyyyyYYyyyyyyo.', '..yyyyyyyyyyyo..', '...yyyyyyyyyo...', '....Yyyyyyyo....', '....Yyyyyyyo....', '...Yyyyooyyyo...',
        '...Yyoo..yyyo...', '..Yyo......yyo..', '..yo........yo..', '................']),
    'twinkb': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e', 'h': '#f2f2f5'}, [
        '................', '.......Yy.......', '......YYyy......', '......Yhyy......', '.....YYhYyy.....', '.YYYYhhhhhYYYYy.',
        '.yyyyyYhYyyyyyo.', '..yyyyyhyyyyyo..', '...yyyyYyyyyo...', '....Yyyyyyyo....', '....Yyyyyyyo....', '...Yyyyooyyyo...',
        '...Yyoo..yyyo...', '..Yyo......yyo..', '..yo........yo..', '................']),
    'twinkc': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e'}, [
        '................', '.......Yy.......', '......Yyyy......', '......Yyyy......', '.....YyYyyy.....', '.YYYYyYYYyyYYYy.',
        '.yyyyyYYyyyyyyo.', '..yyyyyyyyyyyo..', '...yyyyyyyyyo...', '....Yyyyyyyo....', '....Yyyyyyyo....', '...Yyyyooyyyo...',
        '...Yyoo..yyyo...', '..Yyo......yyo..', '..yo........yo..', '................']),
    'flasha': ({'Y': '#fff2a8', 'y': '#ffd23f', 'h': '#f2f2f5'}, [
        '................', '.......YYYYYYY..', '......YYhhYYy...', '......YYhhYYy...', '.....YYYhYYy....', '.....YYhhYy.....',
        '..YYYYhhhhYYYY..', '..YyyYYhhhhYy...', '.....YYYhYYy....', '.....YYhYYy.....', '.....YYhYy......', '....YYhYy.......',
        '....YhYy........', '....YYy.........', '....Yy..........', '................']),
    'flashb': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e', 'h': '#f2f2f5'}, [
        '................', '.......YYYYYYy..', '..h...Yyyyyyo...', '......YyYYyyo...', '.....YyyYyyo....', '.....Yyyyyo.....',
        '..YYYyyyyyyYYy..', '..yooyyyyyyyo...', '.....Yyyyyyo....', '.....Yyyyyo.....', '.....Yyyyo....Y.', '....Yyyyo.......',
        '....Yyyo........', '....Yyo....h....', '....yo..........', '................']),
    'glinta': ({'B': '#b8dcff', 'b': '#4aa3ff', 'n': '#2a6fc0', 'h': '#f2f2f5'}, [
        '................', '................', '................', '....BBhhBBbb....', '...BBhhBBBbbb...', '..BBhhBBBBbbbb..',
        '.bbhhbbbbbbbbbb.', '.bhhbbbBBnnnnnn.', '..hbbbbBBnnnnn..', '...bbbbBBnnnn...', '....bbbBBnnn....', '.....bbBBnn.....',
        '......bBBn......', '.......BB.......', '................', '................']),
    'glintb': ({'B': '#b8dcff', 'b': '#4aa3ff', 'n': '#2a6fc0', 'h': '#f2f2f5'}, [
        '................', '................', '................', '....BBBBBBbh....', '...BBBBBBBhhb...', '..BBBBBBBhhbbb..',
        '.bbbbbbbhhbbbbb.', '.bbbbbbhhnnnnnn.', '..bbbbhhBnnnnn..', '...bbhhBBnnnn...', '....hhbBBnnn....', '.....bbBBnn.....',
        '......bBBn......', '.......BB.......', '................', '................']),
    'glintc': ({'B': '#b8dcff', 'b': '#4aa3ff', 'n': '#2a6fc0', 'h': '#f2f2f5'}, [
        '................', '................', '................', '....BBBBBBbb....', '...BBBBBBBbbb...', '..BBBBBBBBbbbb..',
        '.bbbbbbbbbbbbhh.', '.bbbbbbBBnnnhhn.', '..bbbbbBBnnhhn..', '...bbbbBBnhhn...', '....bbbBBhhn....', '.....bbBhhn.....',
        '......bhhn......', '.......hB.......', '................', '................']),
    'lootbox': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e', 'r': '#ff4a4a', 'v': '#b07cff', 'u': '#7448b8'}, [
        '................', '................', '..YvvYYYYYYvvy..', '.Yyvuyyyyyyvuyy.', '.Yyvuyyyyyyvuyo.', '.yovuoooooovuoo.',
        '.vvvvvvvvvvvvvv.', '.YYvuYvrruYvuYy.', '.Yyvuyvrruyvuyo.', '.Yyvuyvuuuyvuyo.', '.Yyvuyyyyyyvuyo.', '.Yyvuyyyyyyvuyo.',
        '.yovuoooooovuoo.', '................', '................', '................']),
    'opena': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e', 'r': '#ff4a4a', 'v': '#b07cff', 'u': '#7448b8'}, [
        '................', '..YvvYYYYYYvvy..', '.Yyvuyyyyyyvuyy.', '.Yyvuyyyyyyvuyo.', '.yovuoooooovuoo.', '..YYYYYYYYYYYY..',
        '.vvvvvvvvvvvvvv.', '.YYvuYvrruYvuYy.', '.Yyvuyvrruyvuyo.', '.Yyvuyvuuuyvuyo.', '.Yyvuyyyyyyvuyo.', '.Yyvuyyyyyyvuyo.',
        '.yovuoooooovuoo.', '................', '................', '................']),
    'openb': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e', 'r': '#ff4a4a', 'v': '#b07cff', 'u': '#7448b8', 'k': '#2a2a36'}, [
        '................', '..YvvYYYYYYvvy..', '.Yyvuyyyyyyvuyy.', '.yovuoooooovuoo.', '.YkkYkkYYkkYkky.', '.ykkkYYYYYYkkko.',
        '.vvvvvvvvvvvvvv.', '.YYvuYvrruYvuYy.', '.Yyvuyvrruyvuyo.', '.Yyvuyvuuuyvuyo.', '.Yyvuyyyyyyvuyo.', '.Yyvuyyyyyyvuyo.',
        '.yovuoooooovuoo.', '................', '................', '................']),
    'openc': ({'Y': '#fff2a8', 'y': '#ffd23f', 'o': '#c99a1e', 'r': '#ff4a4a', 'v': '#b07cff', 'u': '#7448b8', 'k': '#2a2a36'}, [
        '................', '..YYYYYYYYYYYy..', '..YuuuuuuuYuuo..', '..yuuuuuuuuuuo..', '.YkkYkkYYkkkkky.', '.ykkkYYYYYYkkko.',
        '.vvvvvvvvvvvvvv.', '.YYvuYvrruYvuYy.', '.Yyvuyvrruyvuyo.', '.Yyvuyvuuuyvuyo.', '.Yyvuyyyyyyvuyo.', '.Yyvuyyyyyyvuyo.',
        '.yovuoooooovuoo.', '................', '................', '................']),
    'ad': ({'P': '#ffb3de', 'p': '#ff4fb8', 'q': '#b8307f', 's': '#9aa0b0', 'z': '#5c6070'}, [
        '................', '................', '.........Pp.....', '........Ppq.....', '.......Pppq..p..', '......Ppppq.p.p.',
        '.ssPPPppppq.p.p.', '.szPppPPppq.p.p.', '.szPppPpppq.p.p.', '.szpqqppppq.p.p.', '....ssppppq.p.p.', '....sz.pppq..p..',
        '....sz..ppq.....', '....sz...pq.....', '................', '................']),
    'baryga': ({'S': '#e6e8f0', 'c': '#a8987a', 'e': '#e8dcc0', 'k': '#2a2a36', 's': '#9aa0b0', 'z': '#5c6070'}, [
        '................', '.....ssssss.....', '....sssssssz....', '....zzzzzzzz....', '..ssssssssssss..', '....cccccccc....',
        '....ekSeekSc....', '...Seeecceecz...', '..SzeeecccecSs..', '..SszecccccSsz..', '..SssSzcczSssz..', '.SsssszSSzsssss.',
        '.Sssssszzsssssz.', '.Sssssszzsssssz.', '.szzzzzzzzzzzzz.', '................']),
    'bribe': ({'G': '#a8f0b0', 'S': '#e6e8f0', 'f': '#1f8f3a', 'g': '#39d353', 's': '#9aa0b0'}, [
        '................', '................', '................', '..GGSSGGGGGGGGg.', '..GgSsgggffgggf.', '..GgSsggfggfggf.',
        '..GgSsggfggfggf.', '..GgSsgggffgggf.', '..gfSsfffffffff.', '.GggSsgggggggf..', '..ffSsfffffffff.', '.GggSsgggggggf..',
        '..ffSsfffffffff.', '................', '................', '................']),
    'chain': ({'O': '#8a6a10', 'Y': '#fff2a8', 'o': '#c99a1e', 'y': '#ffd23f'}, [
        '................', '.YYYy......YYYy.', '.YOOo......YOOo.', '.yooo......yooo.', '..Yo........Yo..', '.YYYy......YYYy.',
        '.YOOo......YOOo.', '.yooo......yooo.', '..Yo........Yo..', '..YYYy....YYYy..', '..YOOoYYYYYOOo..', '..yoooYOOoyooo..',
        '......yooo......', '.......Yo.......', '.......yo.......', '................']),
    'drip': ({'B': '#b8dcff', 'S': '#e6e8f0', 'b': '#4aa3ff', 'n': '#2a6fc0', 'y': '#ffd23f'}, [
        '................', '....SSSSSSSS....', '....SSS..SSS....', '...BBBBBBBBBb...', '...Bbbbbyybbn...', '...Bbbbyybbbn...',
        '...Bbbyyyybbn...', '...Bbbbyybbbn...', '...Bbbyybbbbn...', '...bbbbbbbbbn...', '....bnnnnnnn....', '.......SS.......',
        '.......Bb.......', '........bb......', '.........bbbS...', '................']),
    'goldgun': ({'Y': '#fff2a8', 'o': '#c99a1e', 'w': '#a0673a', 'x': '#6b3f20', 'y': '#ffd23f'}, [
        '................', '................', '................', '.............y..', '........y....y..', '....YYYYYYYYYo..',
        '.wwwYyyyyowwwyy.', '.wwwwYyyyowxx...', '.wwwxyooooy.....', '.wwx..ww.YYy....', '.wx...wx..Yyy...', '.....wx...yyo...',
        '...........yyy..', '............yo..', '................', '................']),
    'legbat': ({'V': '#e0c8ff', 'u': '#7448b8', 'v': '#b07cff'}, [
        '................', '..........VVVv..', '...V.....Vvvvvv.', '..VVV...VvVVvvu.', '...V...VvvVvvvu.', '.......Vvvvvvvu.',
        '......Vvvvvvvu..', '......Vvvvvuu...', '.....Vvvuuu.....', '.....Vvu....V...', '....Vvu....VVV..', '...Vvu......V...',
        '.VVvu...........', '.Vvvu...........', '.vuuu...........', '................']),
    'noads': ({'R': '#ffa8a8', 'S': '#e6e8f0', 'm': '#b8323a', 'r': '#ff4a4a'}, [
        '................', '................', '......RRRR......', '....RRrrrrrr....', '...RrrSSSSrrr...', '...RrrrSSSSrr...',
        '..RrSrrrSSSSrm..', '..RrSSrrrSSSrm..', '..RrSSSrrrSSrm..', '..RrSSSSrrrSrm..', '...rrSSSSrrrm...', '...rrrSSSSrrm...',
        '....rrrrrrmm....', '......mmmm......', '................', '................']),
    'sale': ({'P': '#ffb3de', 'p': '#ff4fb8', 'q': '#b8307f'}, [
        '................', '..PPPp.......Pp.', '.Ppqqpp.....Ppq.', '.Pq..Pq....Ppq..', '.Pq..Pq...Ppq...', '.ppPPpq..Ppq....',
        '..pqqq..Ppq.....', '.......Ppq......', '......Ppq.......', '.....Ppq..PPPp..', '....Ppq..Ppqqpp.', '...Ppq...Pq..Pq.',
        '..Ppq....Pq..Pq.', '.Ppq.....ppPPpq.', '.pq.......pqqq..', '................']),
    'shield': ({'B': '#b8dcff', 'S': '#e6e8f0', 'b': '#4aa3ff', 'm': '#b8323a', 'n': '#2a6fc0', 'r': '#ff4a4a'}, [
        '................', '.......rr.......', '......rrrr......', '.....rrrrrr.....', '....rrrrrrrr....', '..rrmmmmmmmmrr..',
        '...BBBBBBBBBb...', '...Bbbbbbbbbn...', '...BSSSSSSSSn...', '...bSSSSSSSSn...', '....Bbbbbbbn....', '....bbbbbbbn....',
        '.....bbbbbn.....', '......bbbn......', '.......bn.......', '................']),
    'pawn': ({'P': '#ffb3de', 'p': '#ff4fb8', 'q': '#b8307f'}, [
        '................', '......PPpp......', '.....PPpppp.....', '.....Pppppq.....', '.....Pppppq.....', '......ppqq......',
        '.....PPppqq.....', '......Pppq......', '......Pppq......', '.....Ppppqq.....', '....PPppppqq....', '....Pppppppq....',
        '...PPppppppqq...', '...Pppppppppq...', '..qqqqqqqqqqqq..', '................']),
}


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (255,)


def kenney(sheet, r, c, tint):
    tile = sheet.crop((c * 16, r * 16, c * 16 + 16, r * 16 + 16))
    if tint:
        out = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
        out.paste(Image.new('RGBA', (16, 16), hexrgb(tint)), (0, 0), tile.split()[3])
        return out
    return tile


def drawn(palette, rows):
    assert len(rows) == 16 and all(len(r) == 16 for r in rows), rows
    tile = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != '.':
                tile.putpixel((x, y), hexrgb(palette[ch]))
    return tile


def main():
    src = open(os.path.join(ROOT, 'js', 'gta.js'), encoding='utf-8').read()
    keys = re.search(r"const ICONS = '([a-z,]+)'\.split", src).group(1).split(',')
    sheet = Image.open(KENNEY).convert('RGBA')
    atlas = Image.new('RGBA', (16 * len(keys), 16), (0, 0, 0, 0))
    for i, k in enumerate(keys):
        tile = drawn(*DRAWN[k]) if k in DRAWN else kenney(sheet, *KENNEY_TILES[k])
        atlas.paste(tile, (i * 16, 0))
    atlas.save(OUT, optimize=True)
    print(len(keys), 'icons', os.path.getsize(OUT), 'bytes')


if __name__ == '__main__':
    main()
