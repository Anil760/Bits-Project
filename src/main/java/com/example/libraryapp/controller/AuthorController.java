package com.example.libraryapp.controller;

import com.example.libraryapp.entity.Author;
import com.example.libraryapp.service.AuthorService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
@RequestMapping("/authors")
@RequiredArgsConstructor
public class AuthorController {

    private final AuthorService authorService;

    @GetMapping
    public String listAuthors(Model model) {
        model.addAttribute("authors", authorService.findAll());
        return "author/list";
    }

    @GetMapping("/new")
    public String showCreateForm(Model model) {
        model.addAttribute("author", new Author());
        return "author/form";
    }

    @GetMapping("/edit/{id}")
    public String showEditForm(@PathVariable Long id, Model model) {
        model.addAttribute("author", authorService.findById(id));
        return "author/form";
    }

    @PostMapping("/save")
    public String saveAuthor(@Valid @ModelAttribute Author author,
                             BindingResult result,
                             RedirectAttributes ra) {
        if (result.hasErrors()) {
            return "author/form";
        }
        authorService.save(author);
        ra.addFlashAttribute("message", "Author saved successfully!");
        return "redirect:/authors";
    }

    @GetMapping("/delete/{id}")
    public String deleteAuthor(@PathVariable Long id, RedirectAttributes ra) {
        authorService.deleteById(id);
        ra.addFlashAttribute("message", "Author deleted successfully!");
        return "redirect:/authors";
    }
}