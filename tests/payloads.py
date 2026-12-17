"""Router answers built the way firmware 17.16 builds them (Server.ino)."""

from __future__ import annotations

from pathlib import Path

GS, RS, US, ES = "\x1d", "\x1e", "\x1f", "\x1b"
FIXTURES = Path(__file__).parent / "fixtures"


def parametres() -> str:
    return (FIXTURES / "parametres_17_16.json").read_text(encoding="utf-8")


def ajax_data(second: bool = False) -> str:
    # handleAjaxData: "Deb" RS date RS source RS LTARF RS STGEt RS temps RS Pva_valide GS probe [GS probe2] GS "Fin\r"
    s = RS.join(["Deb", "17/12/2026 14:03:12", "UxIx2", "TEMPO_BLEU", "4", "54.2|-127.00|21.0|-127.00|", "1"])
    s += GS + RS.join(["0", "1450", "0", "1520", "3210", "6800", "12345678", "2345678"])
    if second:
        s += GS + RS.join(["1300", "0", "1350", "0", "4100", "0", "987654", "0"])
    return s + GS + "Fin\r"


def etat_actions() -> str:
    # handleAjax_etatActions: temps GS source GS RMSextIP GS NbActifs GS (i RS titre RS état RS tOnOff RS H*100 RS GS)*
    acts = (
        RS.join(["0", "Chauffe-eau", "63", "0", "212", ""]) + GS
        + RS.join(["1", "Pompe piscine", "On", "30", "350", ""]) + GS
        + RS.join(["2", "Radiateur", "Off", "-60", "0", ""]) + GS
    )
    return GS.join(["54.2|-127.00|21.0|-127.00|", "UxIx2", "0", "3", acts])


def esp32() -> str:
    adr = "192.168.1.50" + US + "routeur" + US + "::" + RS + "192.168.1.1" + RS + "255.255.255.0"
    head = RS.join(["49.25", "3", "-61", "AA:BB:CC:DD:EE:FF", "6", "24:6F:28:11:22:33", "MaBox", adr,
                    "1, 2, 3", "4, 5, 6", "inutil", "123456", "98765", "100/100", "Secteur", "1", "54.2"])
    msgs = "".join(RS + m for m in ["", "", "08:00 Démarrage", "09:12 Wifi OK"])
    return head + GS + msgs + GS + "Voisin (192.168.1.60) " + ES + "100/12" + RS


def mqtt_state(second: bool = True) -> str:
    # SendDataToHomeAssistant (EnvoiMQTT.ino): snprintf'd JSON, "%f" floats, keys per action.
    s = ('{"PuissanceS_M": 0, "PuissanceI_M": 1450, "Tension_M": 231.4, "Intensite_M": 6.3, "PowerFactor_M": 0.98, '
         '"Energie_M_Soutiree":12345678,"Energie_M_Injectee":2345678, "EnergieJour_M_Soutiree":3210, '
         '"EnergieJour_M_Injectee":6800')
    if second:
        s += (',"PuissanceS_T": 1300, "PuissanceI_T": 0, "Tension_T": 231.4, "Intensite_T": 5.6, "PowerFactor_T": 1.00, '
              '"Energie_T_Soutiree":987654,"Energie_T_Injectee":0, "EnergieJour_T_Soutiree":4100, '
              '"EnergieJour_T_Injectee":0, "Frequence":50.01')
    s += ',"Temperature_0": 54.2'
    s += ',"LTARF":"TEMPO_BLEU", "Code_Tarifaire":17,"RTE_Jour":"TEMPO_BLEU", "RTE_Demain":"TEMPO_BLANC"'
    s += ',"Ouverture_Triac":63,"Actif_Triac":1,"Duree_Triac":2.120000,"Force_Triac_OnOff":0'
    s += ',"Ouverture_Relais_1":100,"Actif_Relais_1":1,"Duree_Relais_1":3.500000,"Force_OnOff_Relais_1":30'
    s += ',"Ouverture_Relais_2":0,"Actif_Relais_2":0,"Duree_Relais_2":0.000000,"Force_OnOff_Relais_2":-60'
    s += ',"Ouverture_Relais_3":0,"Actif_Relais_3":0,"Duree_Relais_3":0.000000,"Force_OnOff_Relais_3":0'
    return s + ',"ESP32_On":49.250000}'
