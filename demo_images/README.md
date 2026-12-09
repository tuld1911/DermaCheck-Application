# Demo images

Seven images from the **test** sets (the production model never saw them during training). The model is
trained on Fitzpatrick17k-C only, so the PAD-UFES-20 images are external data. Predictions were obtained
through the server with the production model (ConvNeXt-Tiny, `convnext-tiny-b-v1`).

| File | Ground truth | Source | Prediction (confidence) | Risk (P malignant) | Demonstrates |
|---|---|---|---|---|---|
| 01_ac_tinh_u_hac_to.png | Melanoma (malignant, biopsy) | PAD-UFES-20 | Malignant (0.77) | High (0.77) | Malignant lesion detected |
| 02_ac_tinh_ung_thu_te_bao_day.png | Basal cell carcinoma (biopsy) | PAD-UFES-20 | Malignant (0.72) | High (0.72) | Malignant lesion detected |
| 03_lanh_tinh_day_sung_tiet_ba.png | Seborrheic keratosis (benign) | PAD-UFES-20 | Benign (0.70) | Medium (0.24) | Benign, still flagged for follow-up |
| 04_khong_phai_khoi_u_vay_nen.jpg | Psoriasis (non-neoplastic) | Fitzpatrick17k-C test | Non-neoplastic (0.78) | Low (0.11) | Inflammatory condition, low risk |
| 05_khong_phai_khoi_u_cham.jpg | Eczema (non-neoplastic) | Fitzpatrick17k-C test | Non-neoplastic (0.76) | Low (0.12) | Inflammatory condition, low risk |
| 06_khong_chac_chan_not_ruoi.png | Naevus (benign, biopsy) | PAD-UFES-20 | Benign (0.57), **uncertain** | Low (0.07) | "Uncertain" warning |
| 07_bao_nham_not_ruoi.png | Naevus (benign, biopsy) | PAD-UFES-20 | **Malignant** (0.79) | High (0.79) | Limitation: false alarm |

These cases were chosen to illustrate each kind of output (thesis Table 26) and do not represent the
model's accuracy: on smartphone images the model misses some malignant lesions and raises false alarms,
as reported in the external evaluation.

**Sources and licences.** PAD-UFES-20: Pacheco et al., *Data in Brief* 32 (2020) 106221, CC BY 4.0.
Fitzpatrick17k: Groh et al., CVPR Workshops 2021; Fitzpatrick17k-C: Abhishek et al., *Scientific Data* 2025 —
used for research under the dataset's terms. No DDI image is included (the DDI licence does not allow
redistribution).
