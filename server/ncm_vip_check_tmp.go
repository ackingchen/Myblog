//go:build ignore

package main

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"buchuo/server/internal/config"
)

type encryptedSession struct {
	Version    int    `json:"version"`
	Nonce      string `json:"nonce"`
	Ciphertext string `json:"ciphertext"`
}

type savedSession struct {
	Cookie string `json:"cookie"`
}

func sessionKey(secret []byte) []byte {
	hash := sha256.New()
	_, _ = hash.Write([]byte("buchuo:ncm-session:v1:"))
	_, _ = hash.Write(secret)
	return hash.Sum(nil)
}

func loadCookie(cfg *config.Config) (string, error) {
	raw, err := os.ReadFile(cfg.NCMSessionFile)
	if err != nil {
		return "", err
	}
	var stored encryptedSession
	if err := json.Unmarshal(raw, &stored); err != nil {
		return "", err
	}
	nonce, err := base64.RawStdEncoding.DecodeString(stored.Nonce)
	if err != nil {
		return "", err
	}
	ciphertext, err := base64.RawStdEncoding.DecodeString(stored.Ciphertext)
	if err != nil {
		return "", err
	}
	block, err := aes.NewCipher(sessionKey(cfg.JWTSecret))
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	plain, err := gcm.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return "", err
	}
	var session savedSession
	if err := json.Unmarshal(plain, &session); err != nil {
		return "", err
	}
	if !strings.Contains(session.Cookie, "MUSIC_U=") {
		return "", fmt.Errorf("saved session has no MUSIC_U token")
	}
	return session.Cookie, nil
}

func localGet(client *http.Client, base, path, cookie string, target any) error {
	req, err := http.NewRequest(http.MethodGet, strings.TrimRight(base, "/")+path, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Cookie", cookie)
	req.Header.Set("X-Apicache-Bypass", "1")
	response, err := client.Do(req)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("local API status %d", response.StatusCode)
	}
	return json.NewDecoder(response.Body).Decode(target)
}

func main() {
	cfg := config.Load()
	cookie, err := loadCookie(cfg)
	if err != nil {
		fmt.Printf("SessionCheck=error (%v)\n", err)
		return
	}
	client := &http.Client{Timeout: 12 * time.Second}
	var login struct {
		Data struct {
			Code    int             `json:"code"`
			Account json.RawMessage `json:"account"`
			Profile struct {
				UserID int64 `json:"userId"`
			} `json:"profile"`
		} `json:"data"`
	}
	if err := localGet(client, cfg.NCMAPIBaseURL, "/login/status", cookie, &login); err != nil {
		fmt.Printf("LoginStatus=error (%v)\n", err)
		return
	}
	if login.Data.Code != http.StatusOK || login.Data.Profile.UserID <= 0 || string(login.Data.Account) == "null" || len(login.Data.Account) == 0 {
		fmt.Println("LoginStatus=not_authenticated")
		return
	}
	fmt.Println("LoginStatus=authenticated")

	for _, trackID := range []string{"476513774", "1340006512", "26082345"} {
		var source struct {
			Code int `json:"code"`
			Data []struct {
				ID            int64           `json:"id"`
				URL           string          `json:"url"`
				Level         string          `json:"level"`
				FreeTrialInfo json.RawMessage `json:"freeTrialInfo"`
			} `json:"data"`
		}
		query := url.Values{"id": {trackID}, "level": {"exhigh"}}
		if err := localGet(client, cfg.NCMAPIBaseURL, "/song/url/v1?"+query.Encode(), cookie, &source); err != nil {
			fmt.Printf("Song %s=error (%v)\n", trackID, err)
			continue
		}
		if source.Code != http.StatusOK || len(source.Data) == 0 || source.Data[0].URL == "" {
			fmt.Printf("Song %s=unavailable\n", trackID)
			continue
		}
		if len(source.Data[0].FreeTrialInfo) > 0 && string(source.Data[0].FreeTrialInfo) != "null" {
			fmt.Printf("Song %s=preview\n", trackID)
			continue
		}
		fmt.Printf("Song %s=full (%s)\n", trackID, source.Data[0].Level)
	}
}
